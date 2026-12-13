import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { logActivity } from "@/lib/activity-log";
import { renderArchivedInvoice } from "@/lib/archived-document";
import { resolveDispatchPlan } from "@/lib/dispatch-channel";
import {
  archiveDocument,
  getArchivedDocument,
  markDispatched,
} from "@/lib/document-archive";
import { getEmailCapability } from "@/lib/email-capability";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

const pdfResponse = (bytes: Uint8Array, invoiceId: string) =>
  new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename=invoice-${invoiceId}.pdf`,
    },
  });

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

  const invoice = await prisma.invoice.findUnique({
    where: { id, companyId: session.org.companyId },
    include: {
      items: true,
      companySnapshot: true,
      stornoOf: { select: { invoiceNumber: true, createdAt: true } },
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
  }

  if (!invoice.companySnapshot) {
    return NextResponse.json(
      { error: t("companySnapshotNotFound") },
      { status: 500 },
    );
  }

  let isSend = false;
  let sha256Hash: string | undefined;

  const archiveType = invoice.documentType === "STORNO" ? "STORNO" : "INVOICE";
  const archived = await getArchivedDocument(invoice.id, archiveType);

  if (!archived) {
    const capability = await getEmailCapability(session.org.id);
    const plan = resolveDispatchPlan(invoice, {
      emailAvailable: capability.available,
    });

    // The archived file is the e-invoice (§5): the helper attaches the XML before
    // the archive row exists, so one document keeps one original and one hash.
    const pdfBuffer = await renderArchivedInvoice(
      invoice,
      invoice.companySnapshot,
    );

    if (plan.dispatchesOnDownload) {
      sha256Hash = await archiveDocument({
        invoiceId: invoice.id,
        documentType: archiveType,
        bytes: pdfBuffer,
      });
      await markDispatched(invoice.id, "POST");
      isSend = true;
    }

    await publishDownload(session, invoice, isSend);

    await logDownload({
      session,
      invoice,
      sha256: sha256Hash,
      dispatchChannel: isSend ? "POST" : null,
    });

    return pdfResponse(pdfBuffer, invoice.id);
  }

  await publishDownload(session, invoice, isSend);

  await logDownload({ session, invoice, sha256: archived.sha256 });

  return pdfResponse(archived.bytes, invoice.id);
}

async function publishDownload(
  session: NonNullable<Awaited<ReturnType<typeof getAuthData>>>,
  invoice: { id: string; invoiceNumber: string },
  isSend: boolean,
) {
  try {
    const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
    const channel = ably.channels.get(`org-${session.org?.id}`);

    channel
      .publish({
        name: "invoice_downloaded",
        data: {
          id: invoice.id,
          number: invoice.invoiceNumber,
          userName: session.user.name,
          isSend,
        },
        clientId: session.user.id,
      })
      .catch((err) => console.error("Ably publish error:", err));
  } catch (e) {
    console.error("Ably setup error:", e);
  }
}

async function logDownload({
  session,
  invoice,
  sha256,
  dispatchChannel,
}: {
  session: NonNullable<Awaited<ReturnType<typeof getAuthData>>>;
  invoice: { id: string; invoiceNumber: string; companyId: string };
  sha256?: string;
  dispatchChannel?: "POST" | null;
}) {
  await logActivity({
    userId: session.user.id,
    organizationId: session.org?.id,
    companyId: invoice.companyId,
    action: "DOWNLOAD",
    entityType: "INVOICE",
    entityId: invoice.id,
    metadata: {
      type: "invoice",
      invoiceNumber: invoice.invoiceNumber,
      format: "pdf",
      ...(sha256 ? { sha256 } : {}),
      ...(dispatchChannel ? { dispatchChannel } : {}),
    },
  });
}
