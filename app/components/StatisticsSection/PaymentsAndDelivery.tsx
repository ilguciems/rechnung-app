"use client";

import { useTranslations } from "next-intl";

import { cardClass } from "@/app/components/surface";
import type { DeliveryDataType, PaymentMethodsDataType } from "@/hooks";
import {
  PAYMENT_METHOD_LABEL_KEYS,
  type PaymentMethod,
} from "@/lib/payment-methods";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const percentFormatter = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

type PaymentsAndDeliveryProps = {
  paymentMethods: PaymentMethodsDataType;
  delivery: DeliveryDataType;
};

export function PaymentsAndDelivery({
  paymentMethods,
  delivery,
}: PaymentsAndDeliveryProps) {
  const t = useTranslations("organization.statistics");
  const tInvoice = useTranslations("invoice");

  const methodLabel = (method: string | null) => {
    if (!method) return t("paymentMethodUnknown");

    const key = PAYMENT_METHOD_LABEL_KEYS[method as PaymentMethod];
    return key ? tInvoice(`paymentMethods.${key}`) : method;
  };

  const totalDelivered = delivery.email + delivery.post;
  const deliveryRows = [
    { key: "email", label: t("deliveryEmail"), count: delivery.email },
    { key: "post", label: t("deliveryPost"), count: delivery.post },
  ];

  return (
    <section
      className={`${cardClass} space-y-4`}
      aria-labelledby="payments-delivery-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="payments-delivery-heading" className="text-lg font-semibold">
          {t("paymentsTitle")}
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {t("paymentsHint")}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">
            {t("paymentMethodsHeading")}
          </h4>
          {paymentMethods.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t("paymentMethodsEmpty")}
            </p>
          ) : (
            <ul className="space-y-3">
              {paymentMethods.map((row) => (
                <li key={row.method ?? "unknown"} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm text-gray-600 dark:text-gray-300">
                      {methodLabel(row.method)}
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
                      className="h-full rounded-full bg-green-600"
                      style={{ width: `${Math.round(row.share * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    {t("paymentMethodMeta", {
                      count: row.count,
                      percent: percentFormatter.format(row.share),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">{t("deliveryHeading")}</h4>
          {totalDelivered === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t("deliveryEmpty")}
            </p>
          ) : (
            <>
              <ul className="space-y-3">
                {deliveryRows.map((row) => {
                  const share = row.count / totalDelivered;

                  return (
                    <li key={row.key} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-sm text-gray-600 dark:text-gray-300">
                          {row.label}
                        </span>
                        <span className="shrink-0 text-sm font-medium tabular-nums">
                          {t("deliveryMeta", {
                            count: row.count,
                            percent: percentFormatter.format(share),
                          })}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                      >
                        <div
                          className="h-full rounded-full bg-gray-500"
                          style={{ width: `${Math.round(share * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                {t("deliveryEInvoice", {
                  count: delivery.eInvoice,
                  total: totalDelivered,
                })}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
