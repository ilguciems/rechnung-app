"use client";

import { useTranslations } from "next-intl";

import { cardClass } from "@/app/components/surface";
import type { CustomerBaseDataType, CustomerTypesDataType } from "@/hooks";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const percentFormatter = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

const TYPE_LABEL_KEYS = {
  business: "customerTypeBusiness",
  private: "customerTypePrivate",
} as const;

const TYPE_FILLS = {
  business: "bg-gray-600",
  private: "bg-gray-400",
} as const;

type CustomerStructureProps = {
  customerTypes: CustomerTypesDataType;
  customerBase: CustomerBaseDataType;
};

export function CustomerStructure({
  customerTypes,
  customerBase,
}: CustomerStructureProps) {
  const t = useTranslations("organization.statistics");
  const totalCustomers =
    customerBase.newCustomers + customerBase.returningCustomers;
  const empty = customerTypes.length === 0 && totalCustomers === 0;

  const baseRows = [
    {
      key: "new",
      label: t("customerBaseNew"),
      count: customerBase.newCustomers,
      fill: "bg-green-600",
    },
    {
      key: "returning",
      label: t("customerBaseReturning"),
      count: customerBase.returningCustomers,
      fill: "bg-gray-500",
    },
  ];

  return (
    <section
      className={`${cardClass} space-y-4`}
      aria-labelledby="customer-structure-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="customer-structure-heading" className="text-lg font-semibold">
          {t("customerStructureTitle")}
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {t("customerStructureHint")}
        </p>
      </div>
      {empty ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t("customerStructureEmpty")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="space-y-3">
            <h4 className="text-sm font-semibold">
              {t("customerTypeHeading")}
            </h4>
            <ul className="space-y-3">
              {customerTypes.map((row) => (
                <li key={row.type} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm text-gray-600 dark:text-gray-300">
                      {t(TYPE_LABEL_KEYS[row.type])}
                    </span>
                    <span className="shrink-0 text-sm font-medium tabular-nums">
                      {formatCurrency(row.amount)}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                  >
                    <div
                      className={`h-full rounded-full ${TYPE_FILLS[row.type]}`}
                      style={{ width: `${Math.round(row.share * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    {t("customerTypeMeta", {
                      count: row.count,
                      percent: percentFormatter.format(row.share),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h4 className="text-sm font-semibold">
              {t("customerBaseHeading")}
            </h4>
            <ul className="space-y-3">
              {baseRows.map((row) => {
                const share =
                  totalCustomers > 0 ? row.count / totalCustomers : 0;

                return (
                  <li key={row.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm text-gray-600 dark:text-gray-300">
                        {row.label}
                      </span>
                      <span className="shrink-0 text-sm font-medium tabular-nums">
                        {t("customerBaseValue", { count: row.count })}
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                    >
                      <div
                        className={`h-full rounded-full ${row.fill}`}
                        style={{ width: `${Math.round(share * 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      {t("customerBaseMeta", {
                        percent: percentFormatter.format(share),
                      })}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
