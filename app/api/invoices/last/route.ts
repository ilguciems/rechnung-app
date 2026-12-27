import Ably from "ably";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { auth } from "@/lib/auth";
import { invoiceNumberCounterSuffix } from "@/lib/invoice-number";
import { prisma } from "@/lib/prisma-client";

type DeleteFailureKey =
  | "noInvoices"
  | "lastInvoiceSent"
  | "lastInvoiceStornoed"
  | "lastInvoiceArchived"
  | "lastInvoiceOtherUser"
  | "lastInvoiceNotLatest";

class DeleteLastInvoiceError extends Error {
  constructor(
    readonly status: number,
    readonly key: DeleteFailureKey,
    readonly stornos: string[] = [],
  ) {
    super(key);
  }
}

export async function DELETE(req: Request) {
  const t = await getTranslations("apiErrors");
  const messageFor = (error: DeleteLastInvoiceError): string => {
    switch (error.key) {
      case "lastInvoiceSent":
        return t("lastInvoiceSent");
      case "lastInvoiceStornoed":
        return t("lastInvoiceStornoed", { stornos: error.stornos.join(", ") });
      case "lastInvoiceArchived":
        return t("lastInvoiceArchived");
      case "lastInvoiceOtherUser":
        return t("lastInvoiceOtherUser");
      case "lastInvoiceNotLatest":
        return t("lastInvoiceNotLatest");
      case "noInvoices":
        return t("noInvoices");
    }
  };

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
    const requestedId = new URL(req.url).searchParams.get("id");

    const deleted = await prisma.$transaction(async (tx) => {
      // Serialises with invoice creation: both take the company row lock, so
      // the counter read below cannot move until this transaction ends.
      await tx.$queryRaw`SELECT id FROM "company" WHERE id = ${company.id} FOR UPDATE`;
      const companyRow = await tx.company.findUniqueOrThrow({
        where: { id: company.id },
        select: { lastInvoiceNumber: true },
      });

      if (companyRow.lastInvoiceNumber <= 0) {
        throw new DeleteLastInvoiceError(404, "noInvoices");
      }

      // The last invoice is the one issued with the counter's current value,
      // not merely the newest `createdAt` (which can disagree after two
      // concurrent creations).
      const candidate = await tx.invoice.findFirst({
        where: {
          companyId: company.id,
          documentType: "INVOICE",
          invoiceNumber: {
            endsWith: invoiceNumberCounterSuffix(companyRow.lastInvoiceNumber),
          },
        },
        select: { id: true },
      });

      if (!candidate) {
        throw new DeleteLastInvoiceError(404, "noInvoices");
      }

      // A stale click on a draft that is no longer the last one: a newer
      // invoice exists, so the list the client showed is outdated.
      if (requestedId && candidate.id !== requestedId) {
        throw new DeleteLastInvoiceError(409, "lastInvoiceNotLatest");
      }

      // The row lock keeps a dispatch/archive written for this invoice from
      // slipping in between the guards and the delete.
      await tx.$queryRaw`SELECT id FROM "invoice" WHERE id = ${candidate.id} FOR UPDATE`;
      const lastInvoice = await tx.invoice.findUnique({
        where: { id: candidate.id },
        include: {
          stornos: { select: { invoiceNumber: true } },
          archives: { select: { documentType: true }, take: 1 },
        },
      });

      if (!lastInvoice) {
        throw new DeleteLastInvoiceError(404, "noInvoices");
      }

      if (lastInvoice.invoiceSentAt) {
        throw new DeleteLastInvoiceError(403, "lastInvoiceSent");
      }

      // A storno is a document of its own that references this invoice, and the
      // relation is `onDelete: Restrict` on purpose: deleting the original would
      // leave a correction that reverses nothing. Say so instead of letting the
      // database answer with "Datenbankfehler".
      if (lastInvoice.stornos.length > 0) {
        throw new DeleteLastInvoiceError(
          403,
          "lastInvoiceStornoed",
          lastInvoice.stornos.map((storno) => storno.invoiceNumber),
        );
      }

      // The archive is the original the customer received; once a document has one
      // it is issued, not a draft that can be undone (`document_archive` is
      // `onDelete: Restrict` as well).
      if (lastInvoice.archives.length > 0) {
        throw new DeleteLastInvoiceError(403, "lastInvoiceArchived");
      }

      if (
        membership.role === "member" &&
        lastInvoice.createdByUserId !== session.user.id
      ) {
        throw new DeleteLastInvoiceError(403, "lastInvoiceOtherUser");
      }

      // Conditional on the locked counter value: if anything else moved the
      // counter, the statement matches nothing and the whole delete rolls back.
      const decremented = await tx.company.updateMany({
        where: {
          id: company.id,
          lastInvoiceNumber: companyRow.lastInvoiceNumber,
        },
        data: {
          lastInvoiceNumber: { decrement: 1 },
        },
      });

      if (decremented.count !== 1) {
        throw new DeleteLastInvoiceError(409, "lastInvoiceNotLatest");
      }

      await tx.item.deleteMany({
        where: { invoiceId: lastInvoice.id },
      });

      await tx.invoice.delete({
        where: { id: lastInvoice.id },
      });

      return lastInvoice;
    });

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${membership.organization.id}`);

      channel
        .publish({
          name: "invoice_deleted",
          data: {
            id: deleted.id,
            number: deleted.invoiceNumber,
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
      entityId: deleted.id,
      metadata: {
        type: "invoice",
        invoiceNumber: deleted.invoiceNumber,
      },
    });

    return NextResponse.json({ success: true, deletedId: deleted.id });
  } catch (error) {
    if (error instanceof DeleteLastInvoiceError) {
      return NextResponse.json(
        { error: messageFor(error) },
        { status: error.status },
      );
    }

    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}
