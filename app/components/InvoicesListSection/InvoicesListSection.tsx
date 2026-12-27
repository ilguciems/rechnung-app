"use client";

import { Banknote, BellRing, Square, SquareCheckBig } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  INVOICES_PER_PAGE,
  useDispatchInvoice,
  useDownloadInvoicePdf,
  useDownloadInvoiceXml,
  useDownloadReminderPdf,
  useInvoicesList,
  useMailStatus,
  useToggleInvoicePaid,
} from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import { formatDate } from "@/lib/format-date";
import {
  type InvoiceDispatchFilter,
  type InvoiceStatusFilter,
  type InvoiceTypeFilter,
  STATUSES_BY_TYPE,
} from "@/lib/invoice-filters";
import type { InvoicePeriodFilter } from "@/lib/invoice-period";
import { Button, LinkButton } from "../Button";
import { Select } from "../Select";
import { cardClass, insetCardClass } from "../surface";
import { TextField } from "../TextField";

import {
  ActionMenu,
  DeleteLastInvoiceModal,
  DispatchStatus,
  DraftEditModal,
  InvoicePreviewModal,
  InvoicesSkeleton,
  Pagination,
  PdfLoadingModal,
  RefundModal,
  SendEmailModal,
  SKELETON_KEYS,
  StornoModal,
} from "./components";

import {
  type ActionT,
  buildMahnungOptions,
  getInvoiceActions,
  type Invoice,
} from "./helpers";

/**
 * Height of a full page of rows. Mobile rows are bounded to 11.875rem
 * (2-line number, 1-line customer and dispatch, 3-line status); desktop rows
 * are 8.375rem. Five rows plus four 0.75rem gaps keep pagination in place.
 */
const LIST_HEIGHT = "min-h-[62.375rem] sm:min-h-[44.875rem]";

const EMPTY_SLOT_KEYS = ["slot-1", "slot-2", "slot-3", "slot-4", "slot-5"];

/** The empty-state message takes the middle placeholder of the reserved page. */
const EMPTY_MESSAGE_SLOT = Math.floor(EMPTY_SLOT_KEYS.length / 2);

/**
 * The filters fill their grid cell (four equal columns from md up, two on
 * narrower screens); the smaller text keeps the longest option readable in a
 * quarter of the row.
 */
const FILTER_SELECT_CLASS = "min-w-0 text-sm";

const STATUS_LABEL_KEYS: Record<
  InvoiceStatusFilter,
  | "statusOpen"
  | "statusOverdue"
  | "statusPaid"
  | "statusCancelled"
  | "statusRefundPending"
  | "statusRefundedShort"
> = {
  open: "statusOpen",
  overdue: "statusOverdue",
  paid: "statusPaid",
  cancelled: "statusCancelled",
  "refund-pending": "statusRefundPending",
  refunded: "statusRefundedShort",
};

export default function InvoicesListSection() {
  const t = useTranslations("invoicesList");
  const actionsT = useTranslations("invoicesList.actions") as ActionT;
  const mahnungOpts = buildMahnungOptions(actionsT);
  const {
    searchInput,
    setSearchInput,
    typeFilter,
    setTypeFilter,
    statusFilter,
    setStatusFilter,
    periodFilter,
    setPeriodFilter,
    from,
    to,
    setRange,
    dispatchedFilter,
    setDispatchedFilter,
    page,
    setPage,
    resetFilters,
    hasActiveFilters,
    query,
  } = useInvoicesList();
  const togglePaid = useToggleInvoicePaid();
  const dispatchInvoice = useDispatchInvoice();
  const { data: mailStatus } = useMailStatus();
  const emailAvailable = mailStatus?.canSendEmail ?? false;

  const data = query.data;
  const invoices = data?.data ?? [];
  const totalPages = data?.totalPages ?? 1;
  const emptySlots = Math.max(0, INVOICES_PER_PAGE - invoices.length);

  const [emailModalConfig, setEmailModalConfig] = useState<{
    invoice: Invoice;
    type: "invoice" | "reminder";
    level?: number;
  } | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [stornoInvoice, setStornoInvoice] = useState<Invoice | null>(null);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [refundInvoice, setRefundInvoice] = useState<Invoice | null>(null);
  const [deleteInvoice, setDeleteInvoice] = useState<Invoice | null>(null);

  const { downloadInvoice, loading: invoiceLoading } = useDownloadInvoicePdf();
  const { downloadXml, loading: xmlLoading } = useDownloadInvoiceXml();
  const { downloadReminder, loading: reminderLoading } =
    useDownloadReminderPdf();

  const handleTypeFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setTypeFilter(e.target.value as InvoiceTypeFilter);
  };

  const handleStatusFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(
      e.target.value === "all" ? null : (e.target.value as InvoiceStatusFilter),
    );
  };

  const handlePeriodFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setPeriodFilter(
      e.target.value === "all" ? null : (e.target.value as InvoicePeriodFilter),
    );
  };

  const handleDispatchedFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setDispatchedFilter(
      e.target.value === "all"
        ? null
        : (e.target.value as InvoiceDispatchFilter),
    );
  };

  const handleCloseSendEmailModal = (id: string) => {
    setEmailModalConfig(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  const handleClosePreview = (id: string) => {
    setPreviewInvoiceId(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  const handleCloseStorno = (id: string) => {
    setStornoInvoice(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  const handleCloseEdit = (id: string) => {
    setEditInvoice(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  const handleCloseRefund = (id: string) => {
    setRefundInvoice(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  const handleCloseDelete = (id: string) => {
    setDeleteInvoice(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`${id}-action-button`)
        ?.focus({ preventScroll: true });
    });
  };

  // A storno has no payment status and an invoice no refund state, so the
  // options follow the picked document type (lib/invoice-filters.ts).
  const statusOptions = [
    { label: t("filterAll"), value: "all" },
    ...STATUSES_BY_TYPE[typeFilter].map((value) => ({
      label: t(STATUS_LABEL_KEYS[value]),
      value,
    })),
  ];

  const periodOptions = [
    { label: t("filterAll"), value: "all" },
    { label: t("filterPeriodThisMonth"), value: "this-month" },
    { label: t("filterPeriodLastMonth"), value: "last-month" },
    { label: t("filterPeriodLast30Days"), value: "last-30-days" },
    { label: t("filterPeriodThisYear"), value: "this-year" },
    { label: t("filterPeriodCustom"), value: "custom" },
  ];

  const dispatchOptions = [
    { label: t("filterAll"), value: "all" },
    { label: t("filterDispatched"), value: "true" },
    { label: t("filterNotDispatched"), value: "false" },
  ];

  return (
    <>
      <div>
        <div className="my-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href={APP_ROUTES.INVOICES_NEW} size="sm">
              {t("newInvoice")}
            </LinkButton>
          </div>
        </div>
        {/* Filter */}
        <div className="my-3 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <TextField
              id="invoice-search"
              label={t("filterSearchLabel")}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="min-w-40 flex-1 text-sm"
              labelBg="bg-background"
            />
            {hasActiveFilters && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  resetFilters();
                  // The button disappears with the last active filter, so focus
                  // moves to the search field instead of falling back to <body>.
                  requestAnimationFrame(() => {
                    document
                      .getElementById("invoice-search")
                      ?.focus({ preventScroll: true });
                  });
                }}
                className="shrink-0"
              >
                {t("filterReset")}
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 items-end gap-x-2 gap-y-3 md:grid-cols-4">
            <Select
              id="invoice-type-filter"
              label={t("filterTypeLabel")}
              value={typeFilter}
              onChange={handleTypeFilter}
              options={[
                { label: t("filterInvoices"), value: "invoice" },
                { label: t("filterStornos"), value: "storno" },
                { label: t("filterAllTypes"), value: "all" },
              ]}
              labelBg="bg-background"
              className={FILTER_SELECT_CLASS}
            />
            <Select
              id="invoice-status-filter"
              label={t("filterStatusLabel")}
              value={statusFilter ?? "all"}
              onChange={handleStatusFilter}
              options={statusOptions}
              labelBg="bg-background"
              className={FILTER_SELECT_CLASS}
            />
            <Select
              id="invoice-period-filter"
              label={t("filterPeriodLabel")}
              value={periodFilter ?? "all"}
              onChange={handlePeriodFilter}
              options={periodOptions}
              labelBg="bg-background"
              className={FILTER_SELECT_CLASS}
            />
            <Select
              id="invoice-dispatch-filter"
              label={t("filterDispatchLabel")}
              value={dispatchedFilter ?? "all"}
              onChange={handleDispatchedFilter}
              options={dispatchOptions}
              labelBg="bg-background"
              className={FILTER_SELECT_CLASS}
            />
            {periodFilter === "custom" && (
              <>
                <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-700 dark:text-gray-200">
                  <span>{t("filterDateFrom")}</span>
                  <input
                    type="date"
                    value={from ?? ""}
                    onChange={(e) => setRange(e.target.value, to ?? "")}
                    className="min-w-0 rounded-lg border border-gray-300 bg-white p-2 text-sm dark:scheme-dark dark:border-gray-700 dark:bg-gray-950"
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-700 dark:text-gray-200">
                  <span>{t("filterDateTo")}</span>
                  <input
                    type="date"
                    value={to ?? ""}
                    onChange={(e) => setRange(from ?? "", e.target.value)}
                    className="min-w-0 rounded-lg border border-gray-300 bg-white p-2 text-sm dark:scheme-dark dark:border-gray-700 dark:bg-gray-950"
                  />
                </label>
              </>
            )}
          </div>
        </div>
        {query.isLoading ? (
          <ul
            className={`${cardClass} box-content space-y-3 ${LIST_HEIGHT}`}
            aria-busy="true"
            aria-label={t("loading")}
          >
            {SKELETON_KEYS.map((key) => (
              <InvoicesSkeleton key={key} />
            ))}
          </ul>
        ) : query.error ? (
          <p className="text-red-600">{t("error")}</p>
        ) : invoices.length === 0 ? (
          // Nothing matched: the reserved page stays, drawn as the same dashed
          // placeholders the list uses for unfilled slots, with the message in
          // the middle one, so the view does not collapse and jump.
          <ul
            className={`${cardClass} box-content flex flex-col space-y-3 ${LIST_HEIGHT}`}
          >
            {EMPTY_SLOT_KEYS.map((key, index) => {
              const isMessage = index === EMPTY_MESSAGE_SLOT;

              return (
                <li
                  key={key}
                  aria-hidden={isMessage ? undefined : true}
                  className="relative flex-1 rounded-lg border border-dashed border-gray-300 dark:border-gray-700"
                >
                  {isMessage && (
                    <p
                      role="status"
                      className="absolute inset-0 flex items-center justify-center p-3 text-center text-sm text-gray-600 dark:text-gray-300"
                    >
                      {t("empty")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <ul
            aria-busy={query.isFetching}
            className={`${cardClass} box-content flex flex-col space-y-3 ${LIST_HEIGHT} transition-opacity ${
              query.isPlaceholderData ? "opacity-60" : ""
            }`}
          >
            {invoices.map((inv: Invoice) => {
              return (
                <li
                  key={inv.id}
                  className={`${insetCardClass} flex min-h-47.5 items-center justify-between gap-2 p-4 sm:min-h-0`}
                >
                  {/* min-w-0 lets the text truncate on a phone instead of
                      pushing the menu button out of the card. */}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium wrap-break-word sm:line-clamp-none sm:text-base">
                      <span>{inv.invoiceNumber}</span>
                      <span> / </span>
                      <span>{inv.customerNumber}</span>
                    </p>
                    <p className="flex min-w-0 items-baseline text-sm text-gray-600 dark:text-gray-300 sm:block sm:wrap-break-word">
                      <span className="min-w-0 truncate sm:overflow-visible sm:whitespace-normal">
                        {inv.customerName}
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        {" – "}
                        {formatDate(inv.createdAt)}
                      </span>
                    </p>
                    <p className="text-sm font-semibold">
                      {t("total")}:{" "}
                      {inv.items
                        .map((it) => it.quantity * it.unitPrice)
                        .reduce((a, b) => a + b, 0)
                        .toFixed(2)}{" "}
                      €
                    </p>
                    {inv.documentType === "STORNO" && (
                      // Three lines max on a phone; the shorter labels keep
                      // the badge, reference and refund state visible there.
                      <p className="line-clamp-3 text-sm font-semibold sm:line-clamp-none">
                        <span className="whitespace-nowrap text-red-600 dark:text-red-400">
                          {t("stornoBadge")}
                        </span>
                        {inv.stornoOf && (
                          <>
                            <span
                              aria-hidden="true"
                              className="mx-2 text-gray-400"
                            >
                              ·
                            </span>
                            <span className="whitespace-nowrap font-normal text-gray-600 dark:text-gray-300">
                              {t("stornoReference", {
                                number: inv.stornoOf.invoiceNumber,
                              })}
                            </span>
                            {inv.stornoOf.isPaid && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="mx-2 text-gray-400"
                                >
                                  ·
                                </span>
                                {inv.refundedAt ? (
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap align-bottom text-green-600">
                                    <Banknote
                                      className="w-4 h-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                    {t("statusRefunded", {
                                      date: formatDate(inv.refundedAt),
                                    })}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap align-bottom text-amber-600 dark:text-amber-400">
                                    <Banknote
                                      className="w-4 h-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                    {t("statusRefundPending")}
                                  </span>
                                )}
                              </>
                            )}
                          </>
                        )}
                      </p>
                    )}
                    {inv.documentType === "INVOICE" &&
                      (inv.status === "CANCELLED" ? (
                        <p className="line-clamp-3 text-sm font-semibold text-red-600 dark:text-red-400 sm:line-clamp-none">
                          {inv.stornos.length > 0 ? (
                            <>
                              {t("invoiceLabel")}
                              {" · "}
                              <span className="font-normal">
                                {t("statusCancelledBy", {
                                  numbers: inv.stornos
                                    .map((storno) => storno.invoiceNumber)
                                    .join(", "),
                                })}
                              </span>
                            </>
                          ) : (
                            t("statusCancelled")
                          )}
                        </p>
                      ) : inv.status === "PAID" ? (
                        <p className="text-green-600 text-sm font-semibold">
                          <span className="flex items-center">
                            <SquareCheckBig className="w-4 h-4 mr-2" />{" "}
                            {t("statusPaid")}
                          </span>
                        </p>
                      ) : (
                        <p className="text-sm font-semibold">
                          {inv.overduePaymentLevel &&
                          inv.overduePaymentLevel > 0 ? (
                            <span
                              title={t("qualifiesFor", {
                                level:
                                  mahnungOpts[inv.overduePaymentLevel].title,
                              })}
                              className={`${mahnungOpts[inv.overduePaymentLevel].color} flex items-center`}
                            >
                              <BellRing className="w-4 h-4 mr-2" />
                              <span>{t("overdue")}</span>
                            </span>
                          ) : (
                            <span className="flex items-center text-sm text-gray-600 dark:text-gray-300 font-semibold">
                              <Square className="w-4 h-4 mr-2" />{" "}
                              {t("statusOpen")}
                            </span>
                          )}
                        </p>
                      ))}
                    <DispatchStatus
                      dispatchedAt={inv.dispatchedAt}
                      dispatchChannel={inv.dispatchChannel}
                    />
                  </div>
                  <ActionMenu
                    invoiceId={inv.id}
                    options={getInvoiceActions({
                      inv,
                      downloadInvoice,
                      downloadXml,
                      downloadReminder,
                      setEmailModalConfig,
                      onPreview: setPreviewInvoiceId,
                      onEditDraft: setEditInvoice,
                      onDeleteInvoice: setDeleteInvoice,
                      onDispatchPost: (id) => dispatchInvoice.mutate(id),
                      onCreateStorno: setStornoInvoice,
                      onSetRefund: setRefundInvoice,
                      togglePaid,
                      canSendEmail: emailAvailable,
                      t: actionsT,
                    })}
                  />
                </li>
              );
            })}
            {EMPTY_SLOT_KEYS.slice(0, emptySlots).map((key) => (
              <li
                key={key}
                aria-hidden="true"
                className="flex-1 rounded-lg border border-dashed border-gray-300 dark:border-gray-700"
              />
            ))}
          </ul>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={setPage}
          disabled={query.isPlaceholderData}
        />
      </div>
      <PdfLoadingModal
        isLoading={
          invoiceLoading ||
          reminderLoading ||
          xmlLoading ||
          dispatchInvoice.isPending
        }
        kind={xmlLoading ? "xml" : "pdf"}
      />
      {previewInvoiceId && (
        <InvoicePreviewModal
          invoiceId={previewInvoiceId}
          onClose={() => handleClosePreview(previewInvoiceId)}
        />
      )}
      {emailModalConfig && (
        <SendEmailModal
          invoice={emailModalConfig.invoice}
          type={emailModalConfig.type}
          level={emailModalConfig.level as 1 | 2 | 3}
          isOpen={!!emailModalConfig}
          onClose={() => handleCloseSendEmailModal(emailModalConfig.invoice.id)}
        />
      )}
      {stornoInvoice && (
        <StornoModal
          invoiceId={stornoInvoice.id}
          invoiceNumber={stornoInvoice.invoiceNumber}
          isOpen={!!stornoInvoice}
          onClose={() => handleCloseStorno(stornoInvoice.id)}
        />
      )}
      {editInvoice && (
        <DraftEditModal
          invoice={editInvoice}
          isOpen={!!editInvoice}
          onClose={() => handleCloseEdit(editInvoice.id)}
        />
      )}
      {refundInvoice && (
        <RefundModal
          invoiceId={refundInvoice.id}
          invoiceNumber={refundInvoice.invoiceNumber}
          refundedAt={refundInvoice.refundedAt}
          isOpen={!!refundInvoice}
          onClose={() => handleCloseRefund(refundInvoice.id)}
        />
      )}
      {deleteInvoice && (
        <DeleteLastInvoiceModal
          invoiceId={deleteInvoice.id}
          invoiceNumber={deleteInvoice.invoiceNumber}
          onClose={() => handleCloseDelete(deleteInvoice.id)}
        />
      )}
    </>
  );
}
