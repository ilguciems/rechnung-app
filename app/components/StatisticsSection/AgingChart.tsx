"use client";

import { useTranslations } from "next-intl";

import { cardClass } from "@/app/components/surface";
import type { AgingDataType } from "@/hooks";
import type { AgingBucket } from "@/lib/receivables-aging";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const BUCKET_FILLS: Record<AgingBucket, string> = {
  notDue: "bg-blue-500",
  d1_30: "bg-amber-500",
  d31_60: "bg-orange-500",
  d61_90: "bg-red-400",
  over90: "bg-red-600",
};

const BUCKET_LABEL_KEYS = {
  notDue: "agingBuckets.notDue",
  d1_30: "agingBuckets.d1_30",
  d31_60: "agingBuckets.d31_60",
  d61_90: "agingBuckets.d61_90",
  over90: "agingBuckets.over90",
} as const satisfies Record<AgingBucket, string>;

type AgingChartProps = {
  data: AgingDataType;
};

export function AgingChart({ data }: AgingChartProps) {
  const t = useTranslations("organization.statistics");
  const maxAmount = Math.max(...data.map((row) => row.amount), 0);
  const empty = maxAmount <= 0;

  return (
    <section
      className={`${cardClass} space-y-4`}
      aria-labelledby="aging-chart-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="aging-chart-heading" className="text-lg font-semibold">
          {t("agingTitle")}
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {t("agingHint")}
        </p>
      </div>
      {empty ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t("agingEmpty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {data.map((row) => (
            <li key={row.bucket} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  {t(BUCKET_LABEL_KEYS[row.bucket])}
                </span>
                <span className="text-sm font-medium tabular-nums">
                  {formatCurrency(row.amount)}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
              >
                <div
                  className={`h-full rounded-full ${BUCKET_FILLS[row.bucket]}`}
                  style={{
                    width: `${Math.round((row.amount / maxAmount) * 100)}%`,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
