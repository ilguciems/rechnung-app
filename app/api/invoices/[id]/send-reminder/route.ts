import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { archiveDocument, getArchivedDocument } from "@/lib/document-archive";
import { getEmailCapability } from "@/lib/email-capability";
import { getAuthData } from "@/lib/get-auth-data";
import { generateInvoicePDF, generateMahnungPDF } from "@/lib/pdf";
import { toPdfCompany, toPdfInvoice } from "@/lib/pdf/invoice-data";
import { prisma } from "@/lib/prisma-client";
import { sendOrganizationEmail } from "@/utils/organization-email";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;
    const { to, subject, message, fee } = await req.json();

    const { searchParams } = new URL(req.url);
    const levelParam = searchParams.get("level");
    const level = levelParam ? parseInt(levelParam, 10) : 1;

    if (level !== 1 && level !== 2 && level !== 3) {
      return NextResponse.json(
        { error: t("invalidReminderLevel") },
        { status: 400 },
      );
    }

    const documentType =
      level === 1 ? "REMINDER_1" : level === 2 ? "REMINDER_2" : "REMINDER_3";

    const session = await getAuthData();
    if (!session?.org)
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });

    const capability = await getEmailCapability(session.org.id);
    if (!capability.available) {
      return NextResponse.json(
        { error: t("emailUnavailable") },
        { status: 409 },
      );
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      include: { items: true, companySnapshot: true },
    });

    if (!invoice?.companySnapshot) {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    if (invoice.documentType === "STORNO") {
      return NextResponse.json(
        { error: t("invoiceNotDunnable") },
        { status: 400 },
      );
    }

    const pdfInvoice = toPdfInvoice(invoice);
    const pdfCompany = toPdfCompany(invoice.companySnapshot);

    const archived = await getArchivedDocument(invoice.id, documentType);
    const pdfBuffer = archived
      ? archived.bytes
      : await generateMahnungPDF(pdfInvoice, pdfCompany, {
          mahngebuehr: parseFloat(fee || "0"),
          deadlineDays: 7,
          level: level as 1 | 2 | 3,
        });

    const attachments = [
      {
        fileName: `${level === 1 ? "Zahlungserinnerung" : `${level - 1}.mahnung`}-${invoice.invoiceNumber}.pdf`,
        base64: Buffer.from(pdfBuffer).toString("base64"),
      },
    ];

    if (level === 1) {
      const archivedInvoice = await getArchivedDocument(invoice.id, "INVOICE");
      const originalPdfBuffer =
        archivedInvoice?.bytes ??
        (await generateInvoicePDF(pdfInvoice, pdfCompany));
      attachments.push({
        fileName: `Kopie_Rechnung_${invoice.invoiceNumber}.pdf`,
        base64: Buffer.from(originalPdfBuffer).toString("base64"),
      });
    }

    await sendOrganizationEmail({
      organizationId: session.org.id,
      to,
      recipientName: invoice.customerName,
      subject: subject,
      text: message,
      attachments: attachments,
      html: message.replace(/\n/g, "<br>"),
    });

    const sha256 =
      archived?.sha256 ??
      (await archiveDocument({
        invoiceId: invoice.id,
        documentType,
        bytes: pdfBuffer,
      }));

    await prisma.invoice.update({
      where: { id },
      data: {
        lastSentAt: new Date(),
        lastReminderLevel: level,
        ...(level === 1 &&
          !invoice.firstReminderSentAt && { firstReminderSentAt: new Date() }),
        ...(level === 2 &&
          !invoice.secondReminderSentAt && {
            secondReminderSentAt: new Date(),
          }),
        ...(level === 3 &&
          !invoice.thirdReminderSentAt && { thirdReminderSentAt: new Date() }),
      },
    });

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
    return NextResponse.json({ error }, { status: 500 });
  }
}
