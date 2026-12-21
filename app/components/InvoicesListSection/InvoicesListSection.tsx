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
import { formatDate } from "@/lib/format-date";
import { Select } from "../Select";

import {
  ActionMenu,
  DeleteLastInvoiceButton,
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
 * Height of a full page of rows. Reserving it keeps the pagination in place
 * when the last page has fewer invoices than the page size.
 */
const LIST_HEIGHT = "min-h-[42.25rem]";

const EMPTY_SLOT_KEYS = ["slot-1", "slot-2", "slot-3", "slot-4", "slot-5"];

export default function InvoicesListSection() {
  const t = useTranslations("invoicesList");
  const actionsT = useTranslations("invoicesList.actions") as ActionT;
  const mahnungOpts = buildMahnungOptions(actionsT);
  const {
    setSearchDebounced,
    isPaid,
    setIsPaid,
    typeFilter,
    setTypeFilter,
    page,
    setPage,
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

  const { downloadInvoice, loading: invoiceLoading } = useDownloadInvoicePdf();
  const { downloadXml, loading: xmlLoading } = useDownloadInvoiceXml();
  const { downloadReminder, loading: reminderLoading } =
    useDownloadReminderPdf();

  const handlePaidFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setIsPaid(e.target.value);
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

  return (
    <>
      <div>
        <h2 className="text-xl font-semibold my-5">{t("title")}</h2>
        <DeleteLastInvoiceButton hasInvoices={invoices.length > 0} />
        {/* Filter */}
        <div className="my-3 flex flex-wrap gap-2">
          <input
            type="text"
            placeholder={t("searchPlaceholder")}
            onChange={(e) => setSearchDebounced(e.target.value)}
            className="min-w-0 flex-1 basis-full rounded border p-2 sm:basis-0"
          />
          <Select
            id="invoice-status-filter"
            label={t("filterStatusLabel")}
            value={isPaid}
            onChange={handlePaidFilter}
            options={[
              { label: t("filterAll"), value: "" },
              { label: t("filterPaid"), value: "true" },
              { label: t("filterOpen"), value: "false" },
            ]}
            labelBg="bg-background"
            className="min-w-0 flex-1 sm:flex-none"
          />
          <Select
            id="invoice-type-filter"
            label={t("filterTypeLabel")}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            options={[
              { label: t("filterInvoices"), value: "invoice" },
              { label: t("filterStornos"), value: "storno" },
              { label: t("filterAllTypes"), value: "" },
            ]}
            labelBg="bg-background"
            className="min-w-0 flex-1 sm:flex-none"
          />
        </div>
        {query.isLoading ? (
          <ul
            className={`space-y-3 bg-gray-100 dark:bg-gray-800 rounded ${LIST_HEIGHT}`}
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
          <p className="text-gray-600 dark:text-gray-300">{t("empty")}</p>
        ) : (
          <ul
            aria-busy={query.isFetching}
            className={`flex flex-col space-y-3 bg-gray-100 dark:bg-gray-950 rounded ${LIST_HEIGHT} transition-opacity ${
              query.isPlaceholderData ? "opacity-60" : ""
            }`}
          >
            {invoices.map((inv: Invoice) => {
              return (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-2 border p-3 rounded bg-white dark:bg-gray-900"
                >
                  {/* min-w-0 lets the text wrap on a phone instead of pushing
                      the menu button out of the card. */}
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span>{inv.invoiceNumber}</span>
                      <span> / </span>
                      <span>{inv.customerNumber}</span>
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-300 wrap-break-word">
                      {inv.customerName} – {formatDate(inv.createdAt)}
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
                      // One wrapping meta line: on a desktop the badge, the
                      // reference and the refund state sit on one row (like the
                      // other cards), on a phone they wrap between the tokens
                      // instead of splitting the invoice number.
                      <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                        <span className="whitespace-nowrap text-red-600 dark:text-red-400">
                          {t("stornoBadge")}
                        </span>
                        {inv.stornoOf && (
                          <>
                            <span aria-hidden="true" className="text-gray-400">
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
                                  className="text-gray-400"
                                >
                                  ·
                                </span>
                                {inv.refundedAt ? (
                                  <span className="flex items-center gap-1 whitespace-nowrap text-green-600">
                                    <Banknote
                                      className="w-4 h-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                    {t("statusRefunded", {
                                      date: formatDate(inv.refundedAt),
                                    })}
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 whitespace-nowrap text-amber-600 dark:text-amber-400">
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
                        <p className="text-sm font-semibold text-red-600 dark:text-red-400">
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
                className="flex-1 rounded border border-dashed border-gray-200 dark:border-gray-800"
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
    </>
  );
}
