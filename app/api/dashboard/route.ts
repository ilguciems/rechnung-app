import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { getAuthData } from "@/lib/get-auth-data";
import { getOverduePaymentLevel } from "@/lib/invoice-overdue";
import { roundAmount, toAmount } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";

/** Rows the dashboard shows per list; the summary still counts all of them. */
const LIST_LIMIT = 5;

const itemsSelect = { select: { quantity: true, unitPrice: true } } as const;

const sumItems = (
  items: { quantity: number; unitPrice: Parameters<typeof toAmount>[0] }[],
) =>
  items.reduce(
    (sum, item) => sum + item.quantity * toAmount(item.unitPrice),
    0,
  );

const reminderFields = {
  invoiceSentAt: true,
  lastReminderLevel: true,
  firstReminderSentAt: true,
  secondReminderSentAt: true,
  thirdReminderSentAt: true,
} as const;

export async function GET() {
  const t = await getTranslations("apiErrors");
  const session = await getAuthData();

  if (!session?.org?.companyId) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const companyId = session.org.companyId;
  const now = new Date();

  const [openInvoices, draftCount, refundPending, recent] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        companyId,
        documentType: "INVOICE",
        status: "OPEN",
        // An unsent draft is not a receivable yet; it is counted on its own.
        dispatchedAt: { not: null },
      },
      select: {
        id: true,
        invoiceNumber: true,
        customerNumber: true,
        customerName: true,
        createdAt: true,
        status: true,
        ...reminderFields,
        items: itemsSelect,
        // A partial storno stays on the original, which keeps its status, so
        // the receivable is the invoice plus the corrections that reversed it.
        stornos: { select: { items: itemsSelect } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.invoice.count({
      where: {
        companyId,
        documentType: "INVOICE",
        status: "OPEN",
        dispatchedAt: null,
      },
    }),
    prisma.invoice.findMany({
      where: {
        companyId,
        documentType: "STORNO",
        refundedAt: null,
        stornoOf: { is: { isPaid: true } },
      },
      select: { items: itemsSelect },
    }),
    prisma.invoice.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
      select: {
        id: true,
        invoiceNumber: true,
        customerNumber: true,
        customerName: true,
        createdAt: true,
        documentType: true,
        status: true,
        refundedAt: true,
        ...reminderFields,
        items: itemsSelect,
        stornoOf: { select: { isPaid: true } },
      },
    }),
  ]);

  let openAmount = 0;
  let overdueAmount = 0;
  const overdue: {
    id: string;
    invoiceNumber: string;
    customerNumber: string | null;
    customerName: string;
    createdAt: Date;
    total: number;
  }[] = [];

  for (const invoice of openInvoices) {
    const stornoTotal = invoice.stornos.reduce(
      (sum, storno) => sum + sumItems(storno.items),
      0,
    );
    const total = roundAmount(sumItems(invoice.items) + stornoTotal);

    openAmount += total;

    if (!getOverduePaymentLevel(invoice, now)) continue;

    overdueAmount += total;
    overdue.push({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerNumber: invoice.customerNumber,
      customerName: invoice.customerName,
      createdAt: invoice.createdAt,
      total,
    });
  }

  const refundPendingAmount = refundPending.reduce(
    (sum, storno) => sum + Math.abs(roundAmount(sumItems(storno.items))),
    0,
  );

  return NextResponse.json({
    summary: {
      openAmount: roundAmount(openAmount),
      openCount: openInvoices.length,
      overdueAmount: roundAmount(overdueAmount),
      overdueCount: overdue.length,
      draftCount,
      refundPendingAmount: roundAmount(refundPendingAmount),
      refundPendingCount: refundPending.length,
    },
    overdue: overdue.slice(0, LIST_LIMIT),
    recent: recent.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerNumber: invoice.customerNumber,
      customerName: invoice.customerName,
      createdAt: invoice.createdAt,
      total: roundAmount(sumItems(invoice.items)),
      documentType: invoice.documentType,
      status: invoice.status,
      refundedAt: invoice.refundedAt,
      overdue: getOverduePaymentLevel(invoice, now) !== null,
      refundPending:
        invoice.documentType === "STORNO" &&
        invoice.refundedAt === null &&
        invoice.stornoOf?.isPaid === true,
    })),
  });
}
