"use client";

import { BellRing, Square, SquareCheckBig } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  useDownloadInvoicePdf,
  useDownloadReminderPdf,
  useInvoicesList,
  useToggleInvoicePaid,
} from "@/hooks";
import { formatDate } from "@/lib/format-date";

import {
  ActionMenu,
  DeleteLastInvoiceButton,
  InvoicePreviewModal,
  InvoicesSkeleton,
  Pagination,
  PdfLoadingModal,
  SendEmailModal,
  SKELETON_KEYS,
} from "./components";

import {
  type ActionT,
  buildMahnungOptions,
  getInvoiceActions,
  type Invoice,
} from "./helpers";

export default function InvoicesListSection() {
  const t = useTranslations("invoicesList");
  const actionsT = useTranslations("invoicesList.actions") as ActionT;
  const mahnungOpts = buildMahnungOptions(actionsT);
  const { setSearchDebounced, isPaid, setIsPaid, page, setPage, query } =
    useInvoicesList();
  const togglePaid = useToggleInvoicePaid();

  const data = query.data;
  const invoices = data?.data ?? [];
  const totalPages = data?.totalPages ?? 1;

  const [emailModalConfig, setEmailModalConfig] = useState<{
    invoice: Invoice;
    type: "invoice" | "reminder";
    level?: number;
  } | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);

  const { downloadInvoice, loading: invoiceLoading } = useDownloadInvoicePdf();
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

  return (
    <>
      <div>
        <h2 className="text-xl font-semibold my-5">{t("title")}</h2>
        <DeleteLastInvoiceButton hasInvoices={invoices.length > 0} />
        {/* Filter */}
        <div className="flex gap-2 my-3">
          <input
            type="text"
            placeholder={t("searchPlaceholder")}
            onChange={(e) => setSearchDebounced(e.target.value)}
            className="border p-2 rounded flex-1"
          />
          <select
            aria-label={t("filterLabel")}
            value={isPaid}
            onChange={handlePaidFilter}
            className="border p-2 rounded"
          >
            <option
              className="bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200"
              value=""
            >
              {t("filterAll")}
            </option>
            <option
              className="bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200"
              value="true"
            >
              {t("filterPaid")}
            </option>
            <option
              className="bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200"
              value="false"
            >
              {t("filterOpen")}
            </option>
          </select>
        </div>
        {query.isLoading ? (
          <ul
            className="space-y-3 bg-gray-100 dark:bg-gray-800 rounded min-h-149"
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
            className={`space-y-3 bg-gray-100 dark:bg-gray-950 rounded min-h-149 transition-opacity ${
              query.isPlaceholderData ? "opacity-60" : ""
            }`}
          >
            {invoices.map((inv: Invoice) => {
              return (
                <li
                  key={inv.id}
                  className="flex items-center justify-between border p-3 rounded bg-white dark:bg-gray-900"
                >
                  <div>
                    <p className="font-medium">
                      <span>{inv.invoiceNumber}</span>
                      <span> / </span>
                      <span>{inv.customerNumber}</span>
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-300">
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
                    {inv.isPaid ? (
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
                              level: mahnungOpts[inv.overduePaymentLevel].title,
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
                    )}
                  </div>
                  <ActionMenu
                    invoiceId={inv.id}
                    options={getInvoiceActions({
                      inv,
                      downloadInvoice,
                      downloadReminder,
                      setEmailModalConfig,
                      onPreview: setPreviewInvoiceId,
                      togglePaid,
                      canSendEmail: inv.deliveryMethod === "EMAIL",
                      t: actionsT,
                    })}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={setPage}
          disabled={query.isPlaceholderData}
        />
      </div>
      <PdfLoadingModal isLoading={invoiceLoading || reminderLoading} />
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
    </>
  );
}
