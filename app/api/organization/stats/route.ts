import {
  addMonths,
  differenceInDays,
  format,
  isBefore,
  subDays,
} from "date-fns";
import { de } from "date-fns/locale";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { getAuthData } from "@/lib/get-auth-data";
import { roundAmount, toAmount } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import {
  DEFAULT_STATS_RANGE,
  isStatsRange,
  resolveStatsRange,
} from "@/lib/stats-range";

export async function GET(request: Request) {
  const t = await getTranslations("apiErrors");
  try {
    const session = await getAuthData();
    if (!session?.org?.companyId)
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const requestedRange = searchParams.get("range");
    const range = isStatsRange(requestedRange)
      ? requestedRange
      : DEFAULT_STATS_RANGE;

    const companyId = session.org.companyId;
    const now = new Date();
    const { start, end, monthCount } = resolveStatsRange(range, now);

    const invoices = await prisma.invoice.findMany({
      where: { companyId, createdAt: { gte: start, lt: end } },
      include: {
        items: { select: { unitPrice: true, quantity: true } },
        stornoOf: { select: { status: true } },
      },
    });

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
    const stats = invoices.reduce(
      (acc, inv) => {
        const total = inv.items.reduce(
          (sum, item) => sum + toAmount(item.unitPrice) * item.quantity,
          0,
        );
        const bucket = monthlyData.get(format(inv.createdAt, "yyyy-MM"));

        if (inv.documentType === "STORNO") {
          acc.cancelledAmount += Math.abs(total);

          // A correction lands in the period it was issued (§17 Abs. 1 S. 8):
          // it reduces revenue while the original is still paid, and the open
          // receivable while the original is still open. A fully reversed
          // original is CANCELLED and already excluded above.
          if (inv.stornoOf?.status === "PAID") {
            acc.totalRevenue += total;
            if (bucket) bucket.revenue += total;
          } else if (inv.stornoOf?.status === "OPEN") {
            acc.pendingAmount += total;
            if (bucket) bucket.pending += total;
          }

          return acc;
        }

        if (inv.status === "PAID") {
          acc.totalRevenue += total;
          if (bucket) bucket.revenue += total;
        } else if (inv.status === "OPEN") {
          acc.pendingAmount += total;
          if (bucket) bucket.pending += total;

          if (inv.invoiceSentAt) {
            const dueDate = subDays(now, 30);
            const isInitialOverdue = isBefore(inv.invoiceSentAt, dueDate);
            const daysSinceSent = differenceInDays(now, inv.invoiceSentAt);
            const isDueSoon = daysSinceSent >= 16 && daysSinceSent <= 30;

            const lastReminder =
              inv.thirdReminderSentAt ||
              inv.secondReminderSentAt ||
              inv.firstReminderSentAt;

            const isReminderOverdue =
              lastReminder && isBefore(lastReminder, subDays(now, 14));

            const daysSinceReminder = lastReminder
              ? differenceInDays(now, lastReminder)
              : null;

            const isReminderDueSoon =
              daysSinceReminder !== null &&
              daysSinceReminder >= 7 &&
              daysSinceReminder <= 14;

            if (isInitialOverdue || isReminderOverdue) {
              acc.overdueAmount += total;
            }

            if (isDueSoon || isReminderDueSoon) {
              acc.expectedNext14Days += total;
            }
          }
        }
        return acc;
      },
      {
        totalRevenue: 0,
        pendingAmount: 0,
        overdueAmount: 0,
        expectedNext14Days: 0,
        cancelledAmount: 0,
      },
    );

    const chartData = [...monthlyData.values()].map((bucket) => ({
      ...bucket,
      revenue: roundAmount(bucket.revenue),
      pending: roundAmount(bucket.pending),
    }));

    return NextResponse.json({
      stats: {
        totalRevenue: roundAmount(stats.totalRevenue),
        pendingAmount: roundAmount(stats.pendingAmount),
        overdueAmount: roundAmount(stats.overdueAmount),
        expectedNext14Days: roundAmount(stats.expectedNext14Days),
        cancelledAmount: roundAmount(stats.cancelledAmount),
      },
      chartData,
    });
  } catch (_error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
