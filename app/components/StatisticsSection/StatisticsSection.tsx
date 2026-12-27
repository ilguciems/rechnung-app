"use client";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { cardClass } from "@/app/components/surface";
import { useStats } from "@/hooks";
import { useUrlState } from "@/hooks/useUrlState";
import {
  DEFAULT_STATS_RANGE,
  STATS_RANGES,
  type StatsRange,
} from "@/lib/stats-range";
import { AgingChart } from "./AgingChart";
import { CashFlowChart } from "./CashFlowChart";
import { CustomerStructure } from "./CustomerStructure";
import { PaymentsAndDelivery } from "./PaymentsAndDelivery";
import { RevenueChart } from "./RevenueChart";
import { StatisticsSkeleton } from "./StatisticsSkeleton";
import { TopCustomersChart } from "./TopCustomersChart";
import { VatBreakdown } from "./VatBreakdown";

const RANGE_LABEL_KEYS = {
  "3m": "range3m",
  "6m": "range6m",
  "12m": "range12m",
  ytd: "rangeYtd",
} as const satisfies Record<"3m" | "6m" | "12m" | "ytd", string>;

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

type StatCard = {
  label: string;
  value: string;
  color: string;
  description?: string;
  helperText?: string;
};

function StatCardView({ card }: { card: StatCard }) {
  const t = useTranslations("organization.statistics");

  return (
    <section
      className={`${cardClass} flex min-h-35 flex-col justify-between`}
      aria-labelledby={`label-${card.label}`}
    >
      <div>
        <div className="flex items-center gap-1.5">
          <p
            id={`label-${card.label}`}
            className="min-w-0 text-sm font-medium text-gray-500 dark:text-gray-300 truncate"
          >
            {card.label}
          </p>
          {card.description && (
            <div className="group relative">
              <button
                type="button"
                aria-label={t("additionalInfo", { label: card.label })}
                className="flex items-center rounded-full"
              >
                <Info className="w-4 h-4 text-gray-500 dark:text-gray-300 cursor-help transition-colors group-hover:text-gray-800 group-focus:text-gray-800" />
              </button>
              <div
                role="tooltip"
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block group-focus-within:block w-48 p-2 bg-gray-900 text-white text-[12px] rounded shadow-xl z-10 leading-tight pointer-events-none"
              >
                {card.description}
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-gray-900" />
              </div>
            </div>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
          <output
            className={`font-bold transition-all duration-300 ${card.color} text-2xl`}
            aria-hidden="true"
          >
            {card.value}
          </output>
        </div>
      </div>
      {card.helperText && (
        <div className="mt-2">
          <span className="text-[12px] tracking-wider text-gray-500 dark:text-gray-300">
            {card.helperText}
          </span>
        </div>
      )}
    </section>
  );
}

export default function StatisticsSection() {
  const t = useTranslations("organization.statistics");
  const [range, setRange] = useUrlState<StatsRange>(
    "range",
    DEFAULT_STATS_RANGE,
  );
  const [page, setPage] = useUrlState<number>("page", 0);
  const { data, isLoading, isFetching, isPlaceholderData } = useStats(range);

  // A shorter range has fewer months, so the chart window starts over.
  const selectRange = (nextRange: StatsRange) =>
    setRange(nextRange, { page: "" });

  // UTC, matching the month buckets the API builds on the server.
  const currentYear = new Date().getUTCFullYear();

  const rangeLabel = (value: StatsRange) => {
    if (value === "lastYear") return t("rangeYear", { year: currentYear - 1 });
    if (value === "yearBeforeLast") {
      return t("rangeYear", { year: currentYear - 2 });
    }

    return t(RANGE_LABEL_KEYS[value]);
  };

  const averagePaymentDays = data?.stats.averagePaymentDays ?? null;

  const periodCards: StatCard[] = [
    {
      label: t("totalRevenue"),
      value: formatCurrency(data?.stats.totalRevenue || 0),
      color: "text-green-600",
    },
    {
      label: t("cancelledAmount"),
      value: formatCurrency(data?.stats.cancelledAmount || 0),
      color: "text-gray-600",
      description: t("cancelledDescription"),
      helperText: t("cancelledCount", {
        count: data?.stats.cancelledCount ?? 0,
      }),
    },
    {
      label: t("invoiceCount"),
      value: String(data?.stats.invoiceCount ?? 0),
      color: "text-gray-900 dark:text-gray-100",
      description: t("invoiceCountDescription"),
      helperText:
        data && data.stats.invoiceCount > 0
          ? t("averageInvoice", {
              amount: formatCurrency(data.stats.averageInvoice),
            })
          : undefined,
    },
    {
      label: t("paymentDays"),
      value:
        averagePaymentDays === null
          ? t("paymentDaysEmpty")
          : t("paymentDaysValue", { count: averagePaymentDays }),
      color: "text-gray-900 dark:text-gray-100",
      description: t("paymentDaysDescription"),
      helperText: t("paymentDaysHelper"),
    },
  ];

  const currentCards: StatCard[] = [
    {
      label: t("pendingAmount"),
      value: formatCurrency(data?.stats.pendingAmount || 0),
      color: "text-blue-600",
    },
    {
      label: t("overdueAmount"),
      value: formatCurrency(data?.stats.overdueAmount || 0),
      color: "text-red-600",
    },
    {
      label: t("expectedNext14Days"),
      value: formatCurrency(data?.stats.expectedNext14Days || 0),
      color: "text-amber-600",
      description: t("expectedDescription"),
      helperText: t("expectedHelper"),
    },
  ];

  // Kept outside the loading branch so the pills stay put while a range loads.
  const filters = (
    <fieldset className="mx-0 min-w-0 border-0 p-0">
      <legend className="sr-only">{t("rangeLabel")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {STATS_RANGES.map((value) => {
          const isActive = value === range;

          return (
            <button
              key={value}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectRange(value)}
              className={`flex items-center justify-center rounded-full px-3 py-2 text-sm font-medium transition-colors sm:py-1.5 ${
                isActive
                  ? "bg-gray-950 text-white dark:bg-white dark:text-black"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              }`}
            >
              {rangeLabel(value)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  const periodHeader = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 id="statistics-period-heading" className="text-lg font-semibold">
        {t("periodSection")}
      </h2>
      {filters}
    </div>
  );

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-8">
        <span role="status" className="sr-only">
          {t("loading")}
        </span>
        <section
          aria-labelledby="statistics-period-heading"
          className="space-y-4"
        >
          {periodHeader}
          <StatisticsSkeleton />
        </section>
      </div>
    );
  }

  return (
    <div
      aria-busy={isFetching}
      className={`space-y-8 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
    >
      <section
        aria-labelledby="statistics-period-heading"
        className="space-y-4"
      >
        {periodHeader}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {periodCards.map((card) => (
            <StatCardView key={card.label} card={card} />
          ))}
        </div>
        <div className={`${cardClass} overflow-hidden`}>
          <RevenueChart
            title={t("title")}
            data={data?.chartData || []}
            page={page}
            onPageChange={setPage}
          />
        </div>
        <div className={`${cardClass} overflow-hidden`}>
          <CashFlowChart
            title={t("cashFlowTitle")}
            data={data?.cashFlow || []}
            page={page}
            onPageChange={setPage}
          />
        </div>
        <PaymentsAndDelivery
          paymentMethods={data?.paymentMethods || []}
          delivery={data?.delivery || { email: 0, post: 0, eInvoice: 0 }}
        />
        <VatBreakdown data={data?.vatBreakdown || []} />
        <TopCustomersChart data={data?.topCustomers || []} />
        <CustomerStructure
          customerTypes={data?.customerTypes || []}
          customerBase={
            data?.customerBase || { newCustomers: 0, returningCustomers: 0 }
          }
        />
      </section>

      <section
        aria-labelledby="statistics-current-heading"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="statistics-current-heading" className="text-lg font-semibold">
            {t("currentSection")}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {t("currentHint")}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {currentCards.map((card) => (
            <StatCardView key={card.label} card={card} />
          ))}
        </div>
        <AgingChart data={data?.aging || []} />
      </section>
    </div>
  );
}
