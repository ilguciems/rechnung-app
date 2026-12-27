"use client";

import { useTranslations } from "next-intl";

import { cardClass } from "@/app/components/surface";
import type { VatBreakdownDataType, VatBreakdownRowType } from "@/hooks";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const ROW_LABEL_KEYS = {
  reverseCharge: "vatReverseCharge",
  smallBusiness: "vatSmallBusiness",
} as const;

type VatBreakdownProps = {
  data: VatBreakdownDataType;
};

export function VatBreakdown({ data }: VatBreakdownProps) {
  const t = useTranslations("organization.statistics");
  const totalNet = data.reduce((sum, row) => sum + row.net, 0);
  const totalVat = data.reduce((sum, row) => sum + row.vat, 0);
  const rowLabel = (row: VatBreakdownRowType) =>
    row.kind === "rate"
      ? t("vatRate", { rate: row.rate })
      : t(ROW_LABEL_KEYS[row.kind]);

  return (
    <section
      className={`${cardClass} space-y-4`}
      aria-labelledby="vat-breakdown-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="vat-breakdown-heading" className="text-lg font-semibold">
          {t("vatTitle")}
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {t("vatHint")}
        </p>
      </div>
      {data.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t("vatEmpty")}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-gray-600 dark:text-gray-300">
              <th scope="col" className="pb-2 text-left font-medium">
                {t("vatRateColumn")}
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                {t("vatNet")}
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                {t("vatVat")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.map((row) => (
              <tr key={row.kind === "rate" ? `rate-${row.rate}` : row.kind}>
                <th scope="row" className="py-2 pr-3 text-left font-normal">
                  {rowLabel(row)}
                </th>
                <td className="whitespace-nowrap py-2 text-right tabular-nums">
                  {formatCurrency(row.net)}
                </td>
                <td className="whitespace-nowrap py-2 text-right tabular-nums">
                  {formatCurrency(row.vat)}
                </td>
              </tr>
            ))}
          </tbody>
          {data.length > 1 && (
            <tfoot>
              <tr className="border-t border-gray-200 dark:border-gray-700">
                <th scope="row" className="pt-2 pr-3 text-left font-medium">
                  {t("vatTotal")}
                </th>
                <td className="whitespace-nowrap pt-2 text-right font-medium tabular-nums">
                  {formatCurrency(totalNet)}
                </td>
                <td className="whitespace-nowrap pt-2 text-right font-medium tabular-nums">
                  {formatCurrency(totalVat)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      )}
    </section>
  );
}
