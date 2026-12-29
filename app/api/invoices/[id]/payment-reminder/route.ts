import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { resolveDispatchPlan } from "@/lib/dispatch-channel";
import { archiveDocument, getArchivedDocument } from "@/lib/document-archive";
import { REMINDER_DEADLINE_DAYS } from "@/lib/document-terms";
import { getEmailCapability } from "@/lib/email-capability";
import { getAuthData } from "@/lib/get-auth-data";
import { generateMahnungPDF } from "@/lib/pdf";
import { toPdfCompany, toPdfInvoice } from "@/lib/pdf/invoice-data";
import { prisma } from "@/lib/prisma-client";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  const { id } = await context.params;

  if (!isAllowedRequestOrigin(req)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  const session = await getAuthData();

  if (!session?.org) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const fee = parseFloat(searchParams.get("fee") || "2.50");
  const days = parseInt(
    searchParams.get("days") || String(REMINDER_DEADLINE_DAYS),
    10,
  );
  const level = parseInt(searchParams.get("level") || "1", 10);

  if (level !== 1 && level !== 2 && level !== 3) {
    return NextResponse.json(
      { error: t("invalidReminderLevel") },
      { status: 400 },
    );
  }

  const documentType =
    level === 1 ? "REMINDER_1" : level === 2 ? "REMINDER_2" : "REMINDER_3";

  const invoice = await prisma.invoice.findUnique({
    where: { id, companyId: session.org.companyId },
    include: { items: true, companySnapshot: true },
  });

  if (!invoice) {
    return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
  }

  if (invoice.documentType === "STORNO") {
    return NextResponse.json(
      { error: t("invoiceNotDunnable") },
      { status: 400 },
    );
  }

  if (!invoice.companySnapshot) {
    return NextResponse.json(
      { error: t("companySnapshotMissing") },
      { status: 500 },
    );
  }

  const archived = await getArchivedDocument(invoice.id, documentType);
  const pdfBuffer = archived
    ? null
    : await generateMahnungPDF(
        toPdfInvoice(invoice),
        toPdfCompany(invoice.companySnapshot),
        {
          mahngebuehr: fee,
          deadlineDays: days,
          level: level as 1 | 2 | 3,
        },
      );

  let sha256 = archived?.sha256;
  let dispatchedNow = false;

  if (!archived) {
    const capability = await getEmailCapability(session.org.id);
    const plan = resolveDispatchPlan(invoice, {
      emailAvailable: capability.available,
    });

    if (plan.dispatchesOnDownload) {
      const dateField =
        level === 1
          ? "firstReminderSentAt"
          : level === 2
            ? "secondReminderSentAt"
            : "thirdReminderSentAt";

      if (!invoice[dateField as keyof typeof invoice]) {
        const now = new Date();
        await prisma.invoice.update({
          where: { id },
          data: {
            [dateField]: now,
            lastReminderLevel: level,
            lastSentAt: now,
          },
        });
      }

      sha256 = await archiveDocument({
        invoiceId: invoice.id,
        documentType,
        bytes: pdfBuffer as Uint8Array,
      });
      dispatchedNow = true;
    }
  }

  try {
    const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
    const channel = ably.channels.get(`org-${session.org.id}`);

    channel
      .publish({
        name: "invoice_reminder_downloaded",
        data: {
          id: invoice.id,
          number: invoice.invoiceNumber,
          userName: session.user.name,
          isSend: dispatchedNow,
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
    action: "DOWNLOAD",
    entityType: "INVOICE",
    entityId: invoice.id,
    metadata: {
      type: "payment-reminder",
      invoiceNumber: invoice.invoiceNumber,
      format: "pdf",
      level,
      ...(sha256 ? { sha256 } : {}),
    },
  });

  const body = archived?.bytes ?? (pdfBuffer as Uint8Array);

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename=mahnung-${level}-${invoice.invoiceNumber}.pdf`,
    },
  });
}
