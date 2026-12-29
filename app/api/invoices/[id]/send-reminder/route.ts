import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import {
  DispatchInProgressError,
  withInvoiceDispatchLock,
} from "@/lib/dispatch-lock";
import { archiveDocument, getArchivedDocument } from "@/lib/document-archive";
import { REMINDER_DEADLINE_DAYS } from "@/lib/document-terms";
import { getEmailCapability } from "@/lib/email-capability";
import { emailSchema } from "@/lib/email-templates";
import { prepareEmailForSend } from "@/lib/email-templates/prepare-email";
import { getAuthData } from "@/lib/get-auth-data";
import { generateInvoicePDF, generateMahnungPDF } from "@/lib/pdf";
import { toPdfCompany, toPdfInvoice } from "@/lib/pdf/invoice-data";
import { sendOrganizationEmail } from "@/utils/organization-email";

const reminderEmailSchema = emailSchema.extend({
  fee: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;

    const { searchParams } = new URL(req.url);
    const levelParam = searchParams.get("level");
    const level = levelParam ? parseInt(levelParam, 10) : 1;

    if (level !== 1 && level !== 2 && level !== 3) {
      return NextResponse.json(
        { error: t("invalidReminderLevel") },
        { status: 400 },
      );
    }

    const session = await getAuthData();
    if (!session?.org)
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });

    const parsedBody = reminderEmailSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: t("invalidEmailPayload") },
        { status: 400 },
      );
    }
    const { to, subject, html, fee } = parsedBody.data;

    const documentType =
      level === 1 ? "REMINDER_1" : level === 2 ? "REMINDER_2" : "REMINDER_3";

    const org = session.org;
    const capability = await getEmailCapability(org.id);
    if (!capability.available) {
      return NextResponse.json(
        { error: t("emailUnavailable") },
        { status: 409 },
      );
    }

    const prepared = prepareEmailForSend({ subject, html });
    if (!prepared.bodyHtml) {
      return NextResponse.json(
        { error: t("invalidEmailPayload") },
        { status: 400 },
      );
    }

    // The lock keeps two clicks (or a reminder racing an invoice dispatch) from
    // mailing the same reminder twice; the invoice is re-read under the lock.
    const result = await withInvoiceDispatchLock(id, async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id, companyId: org.companyId },
        include: { items: true, companySnapshot: true },
      });

      if (!invoice?.companySnapshot) {
        return { outcome: "missingData" as const };
      }

      if (invoice.documentType === "STORNO") {
        return { outcome: "notDunnable" as const };
      }

      const pdfInvoice = toPdfInvoice(invoice);
      const pdfCompany = toPdfCompany(invoice.companySnapshot);

      const archived = await getArchivedDocument(invoice.id, documentType, tx);
      const pdfBuffer = archived
        ? archived.bytes
        : await generateMahnungPDF(pdfInvoice, pdfCompany, {
            mahngebuehr: parseFloat(fee || "0"),
            deadlineDays: REMINDER_DEADLINE_DAYS,
            level: level as 1 | 2 | 3,
          });

      const attachments = [
        {
          fileName: `${level === 1 ? "Zahlungserinnerung" : `${level - 1}.mahnung`}-${invoice.invoiceNumber}.pdf`,
          base64: Buffer.from(pdfBuffer).toString("base64"),
        },
      ];

      if (level === 1) {
        const archivedInvoice = await getArchivedDocument(
          invoice.id,
          "INVOICE",
          tx,
        );
        const originalPdfBuffer =
          archivedInvoice?.bytes ??
          (await generateInvoicePDF(pdfInvoice, pdfCompany));
        attachments.push({
          fileName: `Kopie_Rechnung_${invoice.invoiceNumber}.pdf`,
          base64: Buffer.from(originalPdfBuffer).toString("base64"),
        });
      }

      await sendOrganizationEmail({
        organizationId: org.id,
        to,
        recipientName: invoice.customerName,
        subject,
        text: prepared.text,
        attachments,
        html: prepared.html,
      });

      const sha256 =
        archived?.sha256 ??
        (await archiveDocument({
          invoiceId: invoice.id,
          documentType,
          bytes: pdfBuffer,
          client: tx,
        }));

      const now = new Date();
      await tx.invoice.update({
        where: { id },
        data: {
          lastSentAt: now,
          lastReminderLevel: level,
          ...(level === 1 &&
            !invoice.firstReminderSentAt && { firstReminderSentAt: now }),
          ...(level === 2 &&
            !invoice.secondReminderSentAt && { secondReminderSentAt: now }),
          ...(level === 3 &&
            !invoice.thirdReminderSentAt && { thirdReminderSentAt: now }),
        },
      });

      return { outcome: "sent" as const, invoice, sha256 };
    });

    if (result.outcome === "missingData") {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    if (result.outcome === "notDunnable") {
      return NextResponse.json(
        { error: t("invoiceNotDunnable") },
        { status: 400 },
      );
    }

    const { invoice, sha256 } = result;

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_reminder_email_sent",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
            level,
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    await logActivity({
      userId: session.user.id,
      organizationId: session.org?.id,
      companyId: invoice.companyId,
      action: "SEND",
      entityType: "EMAIL",
      entityId: invoice.id,
      metadata: {
        type: "payment-reminder",
        level,
        invoiceNumber: invoice.invoiceNumber,
        sha256,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof DispatchInProgressError) {
      return NextResponse.json({ error: t("sendInProgress") }, { status: 409 });
    }

    return NextResponse.json({ error }, { status: 500 });
  }
}
