"use client";

import { useTranslations } from "next-intl";
import {
  computeInvoiceTotals,
  getItemGrossTotal,
  getItemTaxRate,
} from "@/lib/invoice-totals";
import { documentChargesVat, type TaxTreatment } from "@/lib/tax-treatment";
import { unitShortLabel } from "@/lib/units";

const euro = (value: number) => `${value.toFixed(2)} €`;

type Item = {
  id: string;
  description: string;
  quantity: number;
  unitCode?: string | null;
  unitPrice: number;
  taxRate: number | null;
};

/** The quantity as the document prints it, unit included. */
const quantityWithUnit = (item: Item) => {
  const unit = unitShortLabel(item.unitCode);

  return unit ? `${item.quantity} ${unit}` : String(item.quantity);
};

export function InvoiceItems({
  items,
  isSubjectToVAT,
  taxTreatment,
}: {
  items: Item[];
  isSubjectToVAT: boolean;
  taxTreatment?: TaxTreatment | null;
}) {
  const t = useTranslations("invoicesList.preview");
  const chargesVat = documentChargesVat(isSubjectToVAT, taxTreatment);

  return (
    <>
      {/* Cards on phones: the columns of the document table do not fit. */}
      <ul className="mt-4 space-y-3 sm:hidden">
        {items.map((item, index) => (
          <li
            key={item.id}
            className="rounded-lg border border-gray-200 p-3 text-sm"
          >
            <p className="font-medium">
              {index + 1}. {item.description}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div className="flex gap-1.5">
                <dt className="text-gray-500">{t("quantity")}</dt>
                <dd>{quantityWithUnit(item)}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-gray-500">{t("unitPrice")}</dt>
                <dd>{euro(item.unitPrice)}</dd>
              </div>
              {chargesVat && (
                <div className="flex gap-1.5">
                  <dt className="text-gray-500">{t("vatRate")}</dt>
                  <dd>{getItemTaxRate(item)}%</dd>
                </div>
              )}
            </dl>
            <p className="mt-2 text-right font-semibold">
              {euro(getItemGrossTotal(item))}
            </p>
          </li>
        ))}
      </ul>

      <table className="mt-4 hidden w-full text-left text-xs sm:table">
        <caption className="sr-only">{t("items")}</caption>
        <thead>
          <tr className="border-b border-gray-900">
            <th scope="col" className="py-1 pr-2 font-bold">
              {t("position")}
            </th>
            <th scope="col" className="py-1 pr-2 font-bold">
              {t("description")}
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-bold">
              {t("quantity")}
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-bold">
              {t("unitPrice")}
            </th>
            {chargesVat && (
              <th scope="col" className="py-1 pr-2 text-right font-bold">
                {t("vatRate")}
              </th>
            )}
            <th scope="col" className="py-1 text-right font-bold">
              {t("total")}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id} className="align-top">
              <td className="py-2 pr-2">{index + 1}</td>
              <td className="py-2 pr-2 wrap-break-word">{item.description}</td>
              <td className="py-2 pr-2 text-right">{quantityWithUnit(item)}</td>
              <td className="py-2 pr-2 text-right">{euro(item.unitPrice)}</td>
              {chargesVat && (
                <td className="py-2 pr-2 text-right">
                  {getItemTaxRate(item)}%
                </td>
              )}
              <td className="py-2 text-right">
                {euro(getItemGrossTotal(item))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function InvoiceTotals({
  items,
  isSubjectToVAT,
  taxTreatment,
}: {
  items: { quantity: number; unitPrice: number; taxRate: number | null }[];
  isSubjectToVAT: boolean;
  taxTreatment?: TaxTreatment | null;
}) {
  const t = useTranslations("invoicesList.preview");
  const chargesVat = documentChargesVat(isSubjectToVAT, taxTreatment);
  const totals = computeInvoiceTotals(items, { isSubjectToVAT, taxTreatment });

  return (
    <div className="mt-4 flex flex-col items-stretch gap-1 text-sm sm:items-end">
      {chargesVat ? (
        <>
          <div className="flex justify-between gap-6 sm:w-72">
            <span className="text-gray-600">{t("net")}</span>
            <span>{euro(totals.netTotal)}</span>
          </div>
          {Object.entries(totals.vatByRate).map(([rate, amount]) => (
            <div key={rate} className="flex justify-between gap-6 sm:w-72">
              <span className="text-gray-600">{t("vatLine", { rate })}</span>
              <span>{euro(amount)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-6 border-t border-gray-300 pt-1 font-bold sm:w-72">
            <span>{t("gross")}</span>
            <span>{euro(totals.grossTotal)}</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex justify-between gap-6 font-bold sm:w-72">
            <span>{t("amount")}</span>
            <span>{euro(totals.grossTotal)}</span>
          </div>
          <p className="mt-2 text-xs text-gray-600">
            {taxTreatment === "REVERSE_CHARGE"
              ? t("reverseChargeNote")
              : t("smallBusinessNote")}
          </p>
        </>
      )}
    </div>
  );
}
