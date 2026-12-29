import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { renderArchivedInvoice } from "@/lib/archived-document";
import {
  DispatchInProgressError,
  withInvoiceDispatchLock,
} from "@/lib/dispatch-lock";
import {
  archiveDocument,
  getArchivedDocument,
  markDispatched,
} from "@/lib/document-archive";
import { invoiceAttachments } from "@/lib/einvoice/attachments";
import { getEmailCapability } from "@/lib/email-capability";
import { emailSchema } from "@/lib/email-templates";
import { prepareEmailForSend } from "@/lib/email-templates/prepare-email";
import { getAuthData } from "@/lib/get-auth-data";
import { sendOrganizationEmail } from "@/utils/organization-email";
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;

    const session = await getAuthData();
    if (!session?.org)
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });

    const parsedBody = emailSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: t("invalidEmailPayload") },
        { status: 400 },
      );
    }
    const { to, subject, html } = parsedBody.data;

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

    // The lock keeps two clicks (or an email racing a print dispatch) from
    // mailing the same invoice twice; the invoice is re-read under the lock so
    // a dispatch that finished meanwhile is seen.
    const result = await withInvoiceDispatchLock(id, async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id, companyId: org.companyId },
        include: {
          items: true,
          companySnapshot: true,
          stornoOf: { select: { invoiceNumber: true, createdAt: true } },
        },
      });

      if (!invoice?.companySnapshot) {
        return { outcome: "missingData" as const };
      }

      if (invoice.dispatchChannel === "POST") {
        return { outcome: "posted" as const };
      }

      const archiveType =
        invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
      const archived = await getArchivedDocument(invoice.id, archiveType, tx);
      const pdfBuffer = archived
        ? archived.bytes
        : await renderArchivedInvoice(invoice, invoice.companySnapshot);

      const isStorno = invoice.documentType === "STORNO";

      // The format is the one frozen with the document, not the company's current
      // setting: what a customer receives must not change after the fact.
      const attachments = await invoiceAttachments({
        bytes: pdfBuffer,
        format: invoice.companySnapshot.eInvoiceFormat,
        invoiceNumber: invoice.invoiceNumber,
        isStorno,
      });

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
          documentType: archiveType,
          bytes: pdfBuffer,
          client: tx,
        }));
      await markDispatched(invoice.id, "EMAIL", { client: tx });

      return { outcome: "sent" as const, invoice, sha256 };
    });

    if (result.outcome === "missingData") {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    if (result.outcome === "posted") {
      return NextResponse.json(
        { error: t("invoiceAlreadyPosted") },
        { status: 409 },
      );
    }

    const { invoice, sha256 } = result;

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_email_sent",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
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
        type: "invoice",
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
