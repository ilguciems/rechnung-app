import { addMonths, format } from "date-fns";
import { de } from "date-fns/locale";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { getAuthData } from "@/lib/get-auth-data";
import {
  getOverduePaymentLevel,
  getReminderState,
} from "@/lib/invoice-overdue";
import { computeInvoiceTotals } from "@/lib/invoice-totals";
import { roundAmount, toAmount, toRate } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import {
  AGING_BUCKETS,
  type AgingBucket,
  agingBucket,
  daysOverdue,
} from "@/lib/receivables-aging";
import {
  DEFAULT_STATS_RANGE,
  isStatsRange,
  resolveStatsRange,
} from "@/lib/stats-range";

const itemsSelect = {
  select: { unitPrice: true, quantity: true },
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

const TOP_CUSTOMERS = 5;

const sumItems = (
  items: { quantity: number; unitPrice: Parameters<typeof toAmount>[0] }[],
) =>
  items.reduce(
    (sum, item) => sum + toAmount(item.unitPrice) * item.quantity,
    0,
  );

export async function GET(request: Request) {
  const t = await getTranslations("apiErrors");
  try {
    const session = await getAuthData();
    if (!session?.org?.companyId)
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });

    if (session.org.role !== "admin")
      return NextResponse.json({ error: t("forbidden") }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const requestedRange = searchParams.get("range");
    const range = isStatsRange(requestedRange)
      ? requestedRange
      : DEFAULT_STATS_RANGE;

    const companyId = session.org.companyId;
    const now = new Date();
    const { start, end, monthCount } = resolveStatsRange(range, now);

    const [
      rangeInvoices,
      openInvoices,
      paidInvoices,
      refundedStornos,
      priorInvoices,
    ] = await Promise.all([
      prisma.invoice.findMany({
        where: { companyId, createdAt: { gte: start, lt: end } },
        include: {
          items: {
            select: { unitPrice: true, quantity: true, taxRate: true },
          },
          stornoOf: { select: { status: true, dispatchedAt: true } },
          companySnapshot: {
            select: { isSubjectToVAT: true, eInvoiceEnabled: true },
          },
        },
      }),
      // Receivables are a snapshot of today and do not depend on the selected
      // range. Partial stornos are netted per invoice, the same way the
      // dashboard computes its open total.
      prisma.invoice.findMany({
        where: {
          companyId,
          documentType: "INVOICE",
          status: "OPEN",
          dispatchedAt: { not: null },
        },
        select: {
          createdAt: true,
          status: true,
          invoiceSentAt: true,
          lastReminderLevel: true,
          firstReminderSentAt: true,
          secondReminderSentAt: true,
          thirdReminderSentAt: true,
          items: itemsSelect,
          stornos: { select: { items: itemsSelect } },
        },
      }),
      // Money arrives after the invoice was issued, so payments are grouped
      // by the month they came in, not by the month of the invoice.
      prisma.invoice.findMany({
        where: {
          companyId,
          documentType: "INVOICE",
          status: "PAID",
          paidAt: { gte: start, lt: end },
        },
        select: {
          createdAt: true,
          paidAt: true,
          paidAtIssue: true,
          paymentMethod: true,
          items: itemsSelect,
        },
      }),
      prisma.invoice.findMany({
        where: {
          companyId,
          documentType: "STORNO",
          refundedAt: { gte: start, lt: end },
        },
        select: { refundedAt: true, items: itemsSelect },
      }),
      // Customers already billed before the range are returning customers;
      // whoever only appears inside the range is new in it.
      prisma.invoice.findMany({
        where: {
          companyId,
          documentType: "INVOICE",
          createdAt: { lt: start },
          OR: [
            { status: "PAID" },
            { status: "OPEN", dispatchedAt: { not: null } },
          ],
        },
        select: { customerId: true, customerName: true },
      }),
    ]);

    const monthlyData = new Map<
      string,
      { monthKey: string; month: string; revenue: number; pending: number }
    >();
    for (let i = 0; i < monthCount; i++) {
      const date = addMonths(start, i);
      const monthKey = format(date, "yyyy-MM");
      monthlyData.set(monthKey, {
        monthKey,
        month: format(date, "MMM", { locale: de }).replace(/\.$/, ""),
        revenue: 0,
        pending: 0,
      });
    }
    const delivery = { email: 0, post: 0, eInvoice: 0 };

    // The channel actually used at first dispatch wins; rows sent before the
    // channel existed fall back to the delivery method the invoice was issued
    // with. An e-invoice is an e-invoice the same way the list counts it: the
    // snapshot switch plus a business customer.
    const addDelivery = (inv: (typeof rangeInvoices)[number]) => {
      const channel = inv.dispatchChannel ?? inv.deliveryMethod;
      if (channel === "POST") delivery.post += 1;
      else delivery.email += 1;

      if (inv.companySnapshot?.eInvoiceEnabled && inv.customerIsBusiness) {
        delivery.eInvoice += 1;
      }
    };

    const rateBuckets = new Map<number, { net: number; vat: number }>();
    let reverseChargeNet = 0;
    let smallBusinessNet = 0;

    // The VAT split uses the same per-document arithmetic the invoice prints:
    // the snapshot decides whether VAT is charged, §13b and §19 documents keep
    // their prices whole, and every line is rounded once.
    const addVat = (inv: (typeof rangeInvoices)[number]) => {
      const isSubjectToVAT = inv.companySnapshot?.isSubjectToVAT ?? false;
      const totals = computeInvoiceTotals(
        inv.items.map((item) => ({
          quantity: item.quantity,
          unitPrice: toAmount(item.unitPrice),
          taxRate: toRate(item.taxRate),
        })),
        { isSubjectToVAT, taxTreatment: inv.taxTreatment },
      );

      if (!isSubjectToVAT) {
        smallBusinessNet += totals.netTotal;
        return;
      }

      if (inv.taxTreatment === "REVERSE_CHARGE") {
        reverseChargeNet += totals.netTotal;
        return;
      }

      for (const [rate, net] of Object.entries(totals.netByRate)) {
        const numericRate = Number(rate);
        const bucket = rateBuckets.get(numericRate) ?? { net: 0, vat: 0 };
        bucket.net += net;
        bucket.vat += totals.vatByRate[numericRate] ?? 0;
        rateBuckets.set(numericRate, bucket);
      }
    };

    const customerTypes = {
      business: { amount: 0, count: 0 },
      private: { amount: 0, count: 0 },
    };

    const addCustomerType = (
      inv: { customerIsBusiness: boolean },
      amount: number,
      count: number,
    ) => {
      const bucket =
        inv.customerIsBusiness !== false
          ? customerTypes.business
          : customerTypes.private;
      bucket.amount += amount;
      bucket.count += count;
    };

    const customerTotals = new Map<
      string,
      {
        customerId: string | null;
        name: string;
        latest: Date;
        amount: number;
        count: number;
      }
    >();

    // Old invoices without a customer link fall back to the frozen name, so
    // the same buyer does not appear twice.
    const addCustomer = (
      inv: { customerId: string | null; customerName: string; createdAt: Date },
      amount: number,
      count: number,
    ) => {
      const key = inv.customerId ?? `name:${inv.customerName}`;
      const entry = customerTotals.get(key);
      if (!entry) {
        customerTotals.set(key, {
          customerId: inv.customerId,
          name: inv.customerName,
          latest: inv.createdAt,
          amount,
          count,
        });
        return;
      }

      entry.amount += amount;
      entry.count += count;
      if (inv.createdAt >= entry.latest) {
        entry.latest = inv.createdAt;
        entry.name = inv.customerName;
      }
    };

    const totals = rangeInvoices.reduce(
      (acc, inv) => {
        const total = sumItems(inv.items);
        const bucket = monthlyData.get(format(inv.createdAt, "yyyy-MM"));

        if (inv.documentType === "STORNO") {
          acc.cancelledAmount += Math.abs(total);
          acc.cancelledCount += 1;

          // A correction lands in the period it was issued (§17 Abs. 1 S. 8):
          // it reduces revenue while the original is still paid, and the open
          // receivable while the original is still open and dispatched. A
          // fully reversed original is CANCELLED and already excluded above.
          if (inv.stornoOf?.status === "PAID") {
            acc.totalRevenue += total;
            if (bucket) bucket.revenue += total;
            addCustomer(inv, total, 0);
            addCustomerType(inv, total, 0);
            addVat(inv);
          } else if (
            inv.stornoOf?.status === "OPEN" &&
            inv.stornoOf.dispatchedAt
          ) {
            if (bucket) bucket.pending += total;
            addCustomer(inv, total, 0);
            addCustomerType(inv, total, 0);
            addVat(inv);
          }

          return acc;
        }

        if (inv.status === "PAID") {
          acc.totalRevenue += total;
          acc.invoiceCount += 1;
          acc.invoiceTotal += total;
          if (bucket) bucket.revenue += total;
          addCustomer(inv, total, 1);
          addCustomerType(inv, total, 1);
          addVat(inv);
          addDelivery(inv);
        } else if (inv.status === "OPEN" && inv.dispatchedAt) {
          // An unsent draft is not a receivable yet: the dashboard counts
          // drafts separately and keeps them out of its open total too.
          acc.invoiceCount += 1;
          acc.invoiceTotal += total;
          if (bucket) bucket.pending += total;
          addCustomer(inv, total, 1);
          addCustomerType(inv, total, 1);
          addVat(inv);
          addDelivery(inv);
        }

        return acc;
      },
      {
        totalRevenue: 0,
        cancelledAmount: 0,
        cancelledCount: 0,
        invoiceCount: 0,
        invoiceTotal: 0,
      },
    );

    let pendingAmount = 0;
    let overdueAmount = 0;
    let expectedNext14Days = 0;
    const agingAmounts: Record<AgingBucket, number> = {
      notDue: 0,
      d1_30: 0,
      d31_60: 0,
      d61_90: 0,
      over90: 0,
    };

    for (const invoice of openInvoices) {
      const total = roundAmount(
        sumItems(invoice.items) +
          invoice.stornos.reduce(
            (sum, storno) => sum + sumItems(storno.items),
            0,
          ),
      );
      pendingAmount += total;

      agingAmounts[agingBucket(daysOverdue(invoice.createdAt, now))] += total;

      const reminderState = getReminderState(invoice, now);
      if (!reminderState) continue;

      // Same Mahnwesen rule as the list, so both screens agree.
      if (getOverduePaymentLevel(invoice, now)) {
        overdueAmount += total;
        continue;
      }

      const daysUntilNextLevel =
        reminderState.daysToWait - reminderState.daysSinceLastAction;

      if (daysUntilNextLevel >= 1 && daysUntilNextLevel <= 14) {
        expectedNext14Days += total;
      }
    }

    const receivedByMonth = new Map<string, number>();
    const paymentMethods = new Map<
      string | null,
      { amount: number; count: number }
    >();
    let receivedTotal = 0;
    let paymentDaysTotal = 0;
    let paymentDaysCount = 0;
    for (const invoice of paidInvoices) {
      if (!invoice.paidAt) continue;
      const amount = sumItems(invoice.items);
      receivedTotal += amount;

      const method = invoice.paymentMethod ?? null;
      const methodBucket = paymentMethods.get(method) ?? {
        amount: 0,
        count: 0,
      };
      methodBucket.amount += amount;
      methodBucket.count += 1;
      paymentMethods.set(method, methodBucket);

      const monthKey = format(invoice.paidAt, "yyyy-MM");
      receivedByMonth.set(
        monthKey,
        (receivedByMonth.get(monthKey) ?? 0) + amount,
      );

      // Invoices paid at issue carry no payment term, so they would pull the
      // average toward zero without saying anything about payment behaviour.
      if (invoice.paidAtIssue) continue;

      paymentDaysTotal +=
        (invoice.paidAt.getTime() - invoice.createdAt.getTime()) / DAY_MS;
      paymentDaysCount += 1;
    }

    const paymentMethodRows = [...paymentMethods.entries()]
      .map(([method, bucket]) => ({
        method,
        amount: roundAmount(bucket.amount),
        count: bucket.count,
        share:
          receivedTotal > 0
            ? Math.round((bucket.amount / receivedTotal) * 1000) / 1000
            : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const averageInvoice =
      totals.invoiceCount > 0 ? totals.invoiceTotal / totals.invoiceCount : 0;
    const averagePaymentDays =
      paymentDaysCount > 0
        ? Math.round((paymentDaysTotal / paymentDaysCount) * 10) / 10
        : null;

    const refundedByMonth = new Map<string, number>();
    for (const storno of refundedStornos) {
      if (!storno.refundedAt) continue;
      const monthKey = format(storno.refundedAt, "yyyy-MM");
      refundedByMonth.set(
        monthKey,
        (refundedByMonth.get(monthKey) ?? 0) + Math.abs(sumItems(storno.items)),
      );
    }

    const chartData = [...monthlyData.values()].map((bucket) => ({
      ...bucket,
      revenue: roundAmount(bucket.revenue),
      pending: roundAmount(bucket.pending),
    }));

    const cashFlow = [...monthlyData.values()].map((bucket) => ({
      monthKey: bucket.monthKey,
      month: bucket.month,
      billed: roundAmount(bucket.revenue + bucket.pending),
      received: roundAmount(receivedByMonth.get(bucket.monthKey) ?? 0),
      refunded: roundAmount(refundedByMonth.get(bucket.monthKey) ?? 0),
    }));

    // A customer with only corrections left in the range has a negative net
    // amount and is not a "top" customer; the share is taken against the
    // positive customer revenue so it stays within 0–100 %.
    const positiveCustomerTotal = [...customerTotals.values()].reduce(
      (sum, customer) => (customer.amount > 0 ? sum + customer.amount : sum),
      0,
    );
    const topCustomers = [...customerTotals.values()]
      .filter((customer) => customer.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, TOP_CUSTOMERS)
      .map((customer) => ({
        customerId: customer.customerId,
        name: customer.name,
        amount: roundAmount(customer.amount),
        count: customer.count,
        share:
          positiveCustomerTotal > 0
            ? Math.round((customer.amount / positiveCustomerTotal) * 1000) /
              1000
            : 0,
      }));

    const customerTypeTotal =
      customerTypes.business.amount + customerTypes.private.amount;
    const customerTypeRows = (["business", "private"] as const)
      .map((type) => ({
        type,
        amount: roundAmount(customerTypes[type].amount),
        count: customerTypes[type].count,
        share:
          customerTypeTotal > 0
            ? Math.round(
                (customerTypes[type].amount / customerTypeTotal) * 1000,
              ) / 1000
            : 0,
      }))
      .filter((row) => row.amount !== 0 || row.count > 0);

    const priorCustomerKeys = new Set(
      priorInvoices.map(
        (prior) => prior.customerId ?? `name:${prior.customerName}`,
      ),
    );
    let newCustomers = 0;
    let returningCustomers = 0;
    for (const [key, customer] of customerTotals) {
      // Only corrections in the range: the customer was not billed in it.
      if (customer.count === 0) continue;

      if (priorCustomerKeys.has(key)) returningCustomers += 1;
      else newCustomers += 1;
    }

    const vatBreakdown = [
      ...[...rateBuckets.entries()]
        .map(([rate, bucket]) => ({
          kind: "rate" as const,
          rate,
          net: roundAmount(bucket.net),
          vat: roundAmount(bucket.vat),
        }))
        .sort((a, b) => b.rate - a.rate)
        .filter((row) => row.net !== 0 || row.vat !== 0),
      ...(roundAmount(reverseChargeNet) !== 0
        ? [
            {
              kind: "reverseCharge" as const,
              net: roundAmount(reverseChargeNet),
              vat: 0,
            },
          ]
        : []),
      ...(roundAmount(smallBusinessNet) !== 0
        ? [
            {
              kind: "smallBusiness" as const,
              net: roundAmount(smallBusinessNet),
              vat: 0,
            },
          ]
        : []),
    ];

    return NextResponse.json({
      stats: {
        totalRevenue: roundAmount(totals.totalRevenue),
        cancelledAmount: roundAmount(totals.cancelledAmount),
        cancelledCount: totals.cancelledCount,
        invoiceCount: totals.invoiceCount,
        averageInvoice: roundAmount(averageInvoice),
        averagePaymentDays,
        pendingAmount: roundAmount(pendingAmount),
        overdueAmount: roundAmount(overdueAmount),
        expectedNext14Days: roundAmount(expectedNext14Days),
      },
      chartData,
      cashFlow,
      paymentMethods: paymentMethodRows,
      delivery,
      vatBreakdown,
      topCustomers,
      customerTypes: customerTypeRows,
      customerBase: { newCustomers, returningCustomers },
      aging: AGING_BUCKETS.map((bucket) => ({
        bucket,
        amount: roundAmount(agingAmounts[bucket]),
      })),
    });
  } catch (_error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
