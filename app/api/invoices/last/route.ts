import Ably from "ably";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma-client";

export async function DELETE() {
  const t = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const membership = await prisma.organizationMember.findFirst({
      where: { userId: session.user.id },
      include: { organization: { include: { company: true } } },
    });

    if (!membership?.organization.company) {
      return NextResponse.json(null);
    }

    const company = membership.organization.company;

    const lastInvoice = await prisma.invoice.findFirst({
      where: { companyId: company.id, documentType: "INVOICE" },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        stornos: { select: { invoiceNumber: true } },
        archives: { select: { documentType: true }, take: 1 },
      },
    });

    if (!lastInvoice) {
      return NextResponse.json({ error: t("noInvoices") }, { status: 404 });
    }

    if (lastInvoice.invoiceSentAt) {
      return NextResponse.json(
        {
          error: t("lastInvoiceSent"),
        },
        { status: 403 },
      );
    }

    // A storno is a document of its own that references this invoice, and the
    // relation is `onDelete: Restrict` on purpose: deleting the original would
    // leave a correction that reverses nothing. Say so instead of letting the
    // database answer with "Datenbankfehler".
    if (lastInvoice.stornos.length > 0) {
      return NextResponse.json(
        {
          error: t("lastInvoiceStornoed", {
            stornos: lastInvoice.stornos
              .map((storno) => storno.invoiceNumber)
              .join(", "),
          }),
        },
        { status: 403 },
      );
    }

    // The archive is the original the customer received; once a document has one
    // it is issued, not a draft that can be undone (`document_archive` is
    // `onDelete: Restrict` as well).
    if (lastInvoice.archives.length > 0) {
      return NextResponse.json(
        { error: t("lastInvoiceArchived") },
        { status: 403 },
      );
    }

    if (
      membership.role === "member" &&
      lastInvoice.createdByUserId !== session.user.id
    ) {
      return NextResponse.json(
        {
          error: t("lastInvoiceOtherUser"),
        },
        { status: 403 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.item.deleteMany({
        where: { invoiceId: lastInvoice.id },
      });

      await tx.invoice.delete({
        where: { id: lastInvoice.id },
      });

      await tx.company.update({
        where: { id: company.id },
        data: {
          lastInvoiceNumber: { decrement: 1 },
        },
      });
    });

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${membership.organization.id}`);

      channel
        .publish({
          name: "invoice_deleted",
          data: {
            id: lastInvoice.id,
            number: lastInvoice.invoiceNumber,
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
      organizationId: membership.organizationId,
      companyId: company.id,
      action: "DELETE",
      entityType: "INVOICE",
      entityId: lastInvoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: lastInvoice.invoiceNumber,
      },
    });

    return NextResponse.json({ success: true, deletedId: lastInvoice.id });
  } catch (error) {
    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}
