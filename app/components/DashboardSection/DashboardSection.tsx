"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { type DashboardRecentInvoice, useDashboard } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import { formatDate } from "@/lib/format-date";
import { LinkButton } from "../Button";
import { cardClass, insetCardClass } from "../surface";
import DashboardSkeleton from "./components/DashboardSkeleton";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formatCurrency = (value: number) => currencyFormatter.format(value || 0);

const listHref = (params: Record<string, string>) =>
  `${APP_ROUTES.INVOICES}?${new URLSearchParams(params).toString()}`;

// The invoice list filters by invoices by default; a storno only shows up
// there when the link also asks for all document types.
const invoiceHref = (invoiceNumber: string, type?: "all") =>
  listHref(type ? { type, q: invoiceNumber } : { q: invoiceNumber });

const ROW_LINK_CLASS = `${insetCardClass} flex items-center justify-between gap-3 p-4 transition-colors hover:border-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:border-gray-600`;

const BADGE_CLASS =
  "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium";

type BadgeTone = "neutral" | "success" | "warning" | "danger";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  success:
    "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  warning:
    "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  danger: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300",
};

function Badge({ tone, children }: { tone: BadgeTone; children: string }) {
  return (
    <span className={`${BADGE_CLASS} ${BADGE_TONES[tone]}`}>{children}</span>
  );
}

function SummaryCard({
  href,
  label,
  value,
  hint,
  tone = "default",
}: {
  href: string;
  label: string;
  value: string;
  hint: string;
  tone?: "default" | "danger" | "warning";
}) {
  const valueTone =
    tone === "danger"
      ? "text-red-600 dark:text-red-400"
      : tone === "warning"
        ? "text-amber-600 dark:text-amber-400"
        : "";

  return (
    <Link
      href={href}
      className={`${cardClass} block transition-colors hover:border-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:border-gray-600`}
    >
      <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-bold ${valueTone}`}>{value}</p>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{hint}</p>
    </Link>
  );
}

function InvoiceRow({
  href,
  invoiceNumber,
  customerNumber,
  customerName,
  createdAt,
  total,
  badge,
}: {
  href: string;
  invoiceNumber: string;
  customerNumber: string | null;
  customerName: string;
  createdAt: string;
  total: string;
  badge: React.ReactNode;
}) {
  return (
    <Link href={href} className={ROW_LINK_CLASS}>
      <div className="min-w-0">
        <p className="line-clamp-2 text-sm font-medium wrap-break-word sm:line-clamp-none sm:text-base">
          <span>{invoiceNumber}</span>
          {customerNumber && (
            <>
              <span> / </span>
              <span>{customerNumber}</span>
            </>
          )}
        </p>
        <p className="truncate text-sm text-gray-600 dark:text-gray-300">
          {customerName} – {formatDate(createdAt)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-semibold">{total}</span>
        {badge}
      </div>
    </Link>
  );
}

export default function DashboardSection() {
  const t = useTranslations("dashboard");
  const { data, isLoading, isFetching, error } = useDashboard();

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-8">
        <span role="status" className="sr-only">
          {t("loading")}
        </span>
        <DashboardSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <p role="alert" className="text-red-600 dark:text-red-400">
        {t("error")}
      </p>
    );
  }

  const { summary } = data;
  const hasInvoices = data.recent.length > 0;

  const recentBadge = (invoice: DashboardRecentInvoice) => {
    if (invoice.documentType === "STORNO") {
      if (invoice.refundPending) {
        return <Badge tone="warning">{t("statusRefundPending")}</Badge>;
      }
      if (invoice.refundedAt) {
        return <Badge tone="success">{t("statusRefunded")}</Badge>;
      }
      return <Badge tone="danger">{t("statusStorno")}</Badge>;
    }

    if (invoice.status === "PAID") {
      return <Badge tone="success">{t("statusPaid")}</Badge>;
    }
    if (invoice.status === "CANCELLED") {
      return <Badge tone="danger">{t("statusCancelled")}</Badge>;
    }
    if (invoice.overdue) {
      return <Badge tone="danger">{t("statusOverdue")}</Badge>;
    }
    return <Badge tone="neutral">{t("statusOpen")}</Badge>;
  };

  return (
    <div aria-busy={isFetching} className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <LinkButton href={APP_ROUTES.INVOICES_NEW} size="sm">
          {t("newInvoice")}
        </LinkButton>
      </div>

      {hasInvoices ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SummaryCard
              href={listHref({ status: "open" })}
              label={t("open")}
              value={formatCurrency(summary.openAmount)}
              hint={t("invoiceCount", { count: summary.openCount })}
            />
            <SummaryCard
              href={listHref({ status: "overdue" })}
              label={t("overdue")}
              value={formatCurrency(summary.overdueAmount)}
              hint={t("invoiceCount", { count: summary.overdueCount })}
              tone={summary.overdueCount > 0 ? "danger" : "default"}
            />
            <SummaryCard
              href={listHref({ status: "open", dispatched: "false" })}
              label={t("drafts")}
              value={String(summary.draftCount)}
              hint={
                summary.draftCount > 0 ? t("draftHint") : t("nothingToSend")
              }
            />
            <SummaryCard
              href={listHref({ type: "storno", status: "refund-pending" })}
              label={t("refundPending")}
              value={formatCurrency(summary.refundPendingAmount)}
              hint={
                summary.refundPendingCount > 0
                  ? t("stornoCount", { count: summary.refundPendingCount })
                  : t("nothingToRefund")
              }
              tone={summary.refundPendingCount > 0 ? "warning" : "default"}
            />
          </div>

          {data.overdue.length > 0 && (
            <section
              aria-labelledby="dashboard-overdue-title"
              className={`${cardClass} space-y-3`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="dashboard-overdue-title"
                  className="text-lg font-semibold"
                >
                  {t("overdueTitle")}
                </h2>
                {summary.overdueCount > data.overdue.length && (
                  <Link
                    href={listHref({ status: "overdue" })}
                    className="rounded text-sm font-medium text-blue-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {t("showAllOverdue")}
                  </Link>
                )}
              </div>
              <ul className="space-y-3">
                {data.overdue.map((invoice) => (
                  <li key={invoice.id}>
                    <InvoiceRow
                      href={invoiceHref(invoice.invoiceNumber)}
                      invoiceNumber={invoice.invoiceNumber}
                      customerNumber={invoice.customerNumber}
                      customerName={invoice.customerName}
                      createdAt={invoice.createdAt}
                      total={formatCurrency(invoice.total)}
                      badge={<Badge tone="danger">{t("statusOverdue")}</Badge>}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-labelledby="dashboard-recent-title"
            className={`${cardClass} space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="dashboard-recent-title" className="text-lg font-semibold">
                {t("recentTitle")}
              </h2>
              <Link
                href={APP_ROUTES.INVOICES}
                className="rounded text-sm font-medium text-blue-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-400 dark:hover:text-blue-300"
              >
                {t("showAllInvoices")}
              </Link>
            </div>
            <ul className="space-y-3">
              {data.recent.map((invoice) => (
                <li key={invoice.id}>
                  <InvoiceRow
                    href={invoiceHref(
                      invoice.invoiceNumber,
                      invoice.documentType === "STORNO" ? "all" : undefined,
                    )}
                    invoiceNumber={invoice.invoiceNumber}
                    customerNumber={invoice.customerNumber}
                    customerName={invoice.customerName}
                    createdAt={invoice.createdAt}
                    total={formatCurrency(invoice.total)}
                    badge={recentBadge(invoice)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <section className={`${cardClass} text-center`}>
          <h2 className="text-lg font-semibold">{t("welcomeTitle")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-gray-600 dark:text-gray-300">
            {t("welcomeText")}
          </p>
        </section>
      )}
    </div>
  );
}
