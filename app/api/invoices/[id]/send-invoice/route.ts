import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { renderArchivedInvoice } from "@/lib/archived-document";
import {
  archiveDocument,
  getArchivedDocument,
  markDispatched,
} from "@/lib/document-archive";
import { invoiceAttachments } from "@/lib/einvoice/attachments";
import { getEmailCapability } from "@/lib/email-capability";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { sendOrganizationEmail } from "@/utils/organization-email";
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;
    const { to, subject, message } = await req.json();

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
      include: {
        items: true,
        companySnapshot: true,
        stornoOf: { select: { invoiceNumber: true, createdAt: true } },
      },
    });

    if (!invoice?.companySnapshot) {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    if (invoice.dispatchChannel === "POST") {
      return NextResponse.json(
        { error: t("invoiceAlreadyPosted") },
        { status: 409 },
      );
    }

    const archiveType =
      invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
    const archived = await getArchivedDocument(invoice.id, archiveType);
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
      organizationId: session.org.id,
      to,
      recipientName: invoice.customerName,
      subject:
        subject ||
        `${isStorno ? "Stornorechnung" : "Rechnung"} ${invoice.invoiceNumber}`,
      text: message,
      attachments,
      html: message.replace(/\n/g, "<br>"),
    });

    const sha256 =
      archived?.sha256 ??
      (await archiveDocument({
        invoiceId: invoice.id,
        documentType: archiveType,
        bytes: pdfBuffer,
      }));
    await markDispatched(invoice.id, "EMAIL");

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
    return NextResponse.json({ error }, { status: 500 });
  }
}
