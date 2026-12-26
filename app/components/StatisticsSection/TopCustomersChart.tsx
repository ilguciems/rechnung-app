"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { cardClass, linkClass } from "@/app/components/surface";
import type { TopCustomersDataType } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const percentFormatter = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

type TopCustomersChartProps = {
  data: TopCustomersDataType;
};

export function TopCustomersChart({ data }: TopCustomersChartProps) {
  const t = useTranslations("organization.statistics");
  const maxAmount = Math.max(...data.map((row) => row.amount), 0);
  const empty = maxAmount <= 0;

  return (
    <section
      className={`${cardClass} space-y-4`}
      aria-labelledby="top-customers-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="top-customers-heading" className="text-lg font-semibold">
          {t("topCustomersTitle")}
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {t("topCustomersHint")}
        </p>
      </div>
      {empty ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t("topCustomersEmpty")}
        </p>
      ) : (
        <ol className="space-y-3">
          {data.map((customer) => {
            const customerHref = `${APP_ROUTES.INVOICES}?${new URLSearchParams({
              q: customer.name,
            }).toString()}`;

            return (
              <li
                key={customer.customerId ?? customer.name}
                className="space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <Link
                    href={customerHref}
                    className={`${linkClass} min-w-0 truncate text-sm`}
                  >
                    {customer.name}
                  </Link>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {formatCurrency(customer.amount)}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                >
                  <div
                    className="h-full rounded-full bg-green-600"
                    style={{
                      width: `${Math.round((customer.amount / maxAmount) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  {t("topCustomersMeta", {
                    count: customer.count,
                    percent: percentFormatter.format(customer.share),
                  })}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
