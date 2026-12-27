import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { renderArchivedInvoice } from "@/lib/archived-document";
import {
  DispatchInProgressError,
  withInvoiceDispatchLock,
} from "@/lib/dispatch-lock";
import { archiveDocument, markDispatched } from "@/lib/document-archive";
import { getAuthData } from "@/lib/get-auth-data";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

/**
 * Marks an invoice as dispatched by post and hands the document over.
 *
 * Needed when email works and the user deliberately prints instead: a plain
 * PDF download would only be a preview in that state. Marking and producing
 * happen in one action on purpose — a record that claims the document went out
 * must not exist without the file that went out, and the reminder clock starts
 * from this moment.
 */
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

  if (!session?.org?.companyId) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const org = session.org;

  try {
    const result = await withInvoiceDispatchLock(id, async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id, companyId: org.companyId },
        include: {
          items: true,
          companySnapshot: true,
          stornoOf: { select: { invoiceNumber: true, createdAt: true } },
        },
      });

      if (!invoice) {
        return { outcome: "notFound" as const };
      }

      if (!invoice.companySnapshot) {
        return { outcome: "missingData" as const };
      }

      if (invoice.dispatchedAt) {
        return { outcome: "alreadyDispatched" as const };
      }

      const pdfBuffer = await renderArchivedInvoice(
        invoice,
        invoice.companySnapshot,
      );

      const archiveType =
        invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
      const sha256 = await archiveDocument({
        invoiceId: invoice.id,
        documentType: archiveType,
        bytes: pdfBuffer,
        client: tx,
      });
      await markDispatched(invoice.id, "POST", { client: tx });

      return { outcome: "dispatched" as const, invoice, pdfBuffer, sha256 };
    });

    if (result.outcome === "notFound") {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    if (result.outcome === "missingData") {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    if (result.outcome === "alreadyDispatched") {
      return NextResponse.json(
        { error: t("invoiceAlreadyDispatched") },
        { status: 409 },
      );
    }

    const { invoice, pdfBuffer, sha256 } = result;

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_dispatched",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
            channel: "POST",
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    await logActivity({
      userId: session.user.id,
      organizationId: session.org.id,
      companyId: invoice.companyId,
      action: "UPDATE",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        sha256,
        changes: {
          dispatchChannel: { old: null, new: "POST" },
        },
      },
    });

    await logActivity({
      userId: session.user.id,
      organizationId: session.org.id,
      companyId: invoice.companyId,
      action: "DOWNLOAD",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        format: "pdf",
        sha256,
        dispatchChannel: "POST",
      },
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`,
        "X-Document-Sha256": sha256,
      },
    });
  } catch (error) {
    if (error instanceof DispatchInProgressError) {
      return NextResponse.json({ error: t("sendInProgress") }, { status: 409 });
    }

    throw error;
  }
}
