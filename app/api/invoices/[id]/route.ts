import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { getAuthData } from "@/lib/get-auth-data";
import { toCompanyAmounts, toInvoiceAmounts } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";

const paidSchema = z.object({
  isPaid: z.boolean({ error: "Bezahlstatus ist erforderlich" }),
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
      include: { items: true, companySnapshot: true },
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
    const { isPaid } = paidSchema.parse(await req.json());
    const session = await getAuthData();

    if (!session?.org) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const oldPaidAt = await prisma.invoice.findUnique({
      where: { id },
      select: { paidAt: true },
    });

    const invoice = await prisma.invoice.update({
      where: { id, companyId: session.org.companyId },
      data: {
        isPaid,
        paidAt: isPaid ? new Date() : null,
      },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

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
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    const changes = {
      isPaid: {
        old: isPaid ? "open" : "paid",
        new: isPaid ? "paid" : "open",
      },
      paidAt: {
        old: (oldPaidAt?.paidAt as Date | null)?.toLocaleString() ?? null,
        new: invoice.paidAt?.toLocaleString() ?? null,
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
