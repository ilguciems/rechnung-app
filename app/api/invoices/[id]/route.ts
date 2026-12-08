import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { getAuthData } from "@/lib/get-auth-data";
import { toCompanyAmounts, toInvoiceAmounts } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";

const paymentSchema = z.object({
  isPaid: z.boolean({ error: "Bezahlstatus ist erforderlich" }),
  paidAt: z.iso.datetime().nullish(),
  paymentMethod: z.string().trim().max(100).nullish(),
});

/**
 * Read-only view of a single invoice for the HTML preview. Deliberately has no
 * side effects, unlike the PDF route that marks invoices as sent and logs the
 * download.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");

  try {
    const { id } = await context.params;
    const session = await getAuthData();

    if (!session?.org?.companyId) {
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

    return NextResponse.json({
      ...toInvoiceAmounts(invoice),
      companySnapshot: invoice.companySnapshot
        ? toCompanyAmounts(invoice.companySnapshot)
        : null,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;
    const { isPaid, paidAt, paymentMethod } = paymentSchema.parse(
      await req.json(),
    );
    const session = await getAuthData();

    if (!session?.org?.companyId) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const existing = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      select: {
        id: true,
        status: true,
        paidAtIssue: true,
        paidAt: true,
        paymentMethod: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    if (existing.status === "CANCELLED" || existing.status === "ISSUED") {
      return NextResponse.json(
        { error: t("invoiceNotPayable") },
        { status: 409 },
      );
    }

    // A document issued with the "received with thanks" note cannot be turned
    // back into an open invoice: the customer's copy would contradict the record.
    if (!isPaid && existing.paidAtIssue) {
      return NextResponse.json(
        { error: t("invoicePaidAtIssue") },
        { status: 409 },
      );
    }

    const invoice = await prisma.invoice.update({
      where: { id: existing.id },
      data: {
        isPaid,
        status: isPaid ? "PAID" : "OPEN",
        paidAt: isPaid ? (paidAt ? new Date(paidAt) : new Date()) : null,
        paymentMethod: isPaid ? paymentMethod || null : null,
      },
      include: { items: true },
    });

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_paid",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
            isPaid: invoice.isPaid,
            status: invoice.status,
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    const changes = {
      status: {
        old: existing.status,
        new: invoice.status,
      },
      paidAt: {
        old: existing.paidAt?.toISOString() ?? null,
        new: invoice.paidAt?.toISOString() ?? null,
      },
      paymentMethod: {
        old: existing.paymentMethod,
        new: invoice.paymentMethod,
      },
    };

    await logActivity({
      userId: session.user.id,
      organizationId: session.org?.id,
      companyId: invoice.companyId,
      action: "UPDATE",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        changes,
      },
    });

    return NextResponse.json(toInvoiceAmounts(invoice));
  } catch (error) {
    console.error(error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((issue) => issue.message).join(", ") },
        { status: 400 },
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}
