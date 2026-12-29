"use client";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { Skeleton } from "@/app/components/Skeleton";
import { listCardClass } from "@/app/components/surface";
import { type ActivityLogType, useLogs } from "@/hooks";
import { formatDateTime } from "@/lib/format-date";
import { TabHeader } from "./TabHeader";

const LOG_SKELETON_KEYS = ["log-1", "log-2", "log-3", "log-4"];

function getUserLabel(log: ActivityLogType) {
  return log.user.name ?? log.user.email;
}

function renderLogMessage(
  log: ActivityLogType,
  t: ReturnType<typeof useTranslations<"logs">>,
) {
  const invoiceNumber = log.metadata.invoiceNumber ?? "";
  const level = log.metadata.level ?? 0;
  const reminderType = level === 1 ? t("paymentReminder") : t("dunning");

  switch (log.entityType) {
    case "INVOICE":
      if (log.action === "CREATE")
        return t("invoiceCreated", { number: invoiceNumber });
      if (log.action === "DELETE")
        return t("invoiceDeleted", { number: invoiceNumber });
      if (log.action === "DOWNLOAD") {
        if (log.metadata.type === "payment-reminder")
          return t("reminderDownloadedPdf", {
            type: reminderType,
            level,
            number: invoiceNumber,
          });
        return t("invoiceDownloadedPdf", { number: invoiceNumber });
      }
      if (log.action === "UPDATE")
        return t("invoiceUpdated", { number: invoiceNumber });
      break;

    case "COMPANY":
      if (log.action === "UPDATE") return t("companyUpdated");
      if (log.action === "CREATE") return t("companyCreated");
      break;

    case "EMAIL":
      if (log.action === "SEND") {
        if (log.metadata.type === "payment-reminder")
          return t("reminderSentEmail", {
            type: reminderType,
            level,
            number: invoiceNumber,
          });
        return t("invoiceSentEmail", { number: invoiceNumber });
      }
      break;
  }

  return t("unknownAction");
}

export default function Logs() {
  const t = useTranslations("logs");
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLogs();
  const logs = data?.pages.flatMap((page) => page.data) ?? [];

  const fieldLabels = useMemo(
    () => ({
      name: t("fields.name"),
      street: t("fields.street"),
      houseNumber: t("fields.houseNumber"),
      zipCode: t("fields.zipCode"),
      city: t("fields.city"),
      country: t("fields.country"),
      phone: t("fields.phone"),
      email: t("fields.email"),
      iban: t("fields.iban"),
      bic: t("fields.bic"),
      bank: t("fields.bank"),
      logoUrl: t("fields.logoUrl"),
      isSubjectToVAT: t("fields.isSubjectToVAT"),
      firstTaxRate: t("fields.firstTaxRate"),
      secondTaxRate: t("fields.secondTaxRate"),
      legalForm: t("fields.legalForm"),
      steuernummer: t("fields.steuernummer"),
      ustId: t("fields.ustId"),
      handelsregisternummer: t("fields.handelsregisternummer"),
      isPaid: t("fields.isPaid"),
      paidAt: t("fields.paidAt"),
      refundedAt: t("fields.refundedAt"),
      status: t("fields.status"),
      paymentMethod: t("fields.paymentMethod"),
    }),
    [t],
  );

  const valueLabels = useMemo(
    () => ({
      yes: t("values.yes"),
      no: t("values.no"),
      paid: t("values.paid"),
      open: t("values.open"),
      issued: t("values.issued"),
      cancelled: t("values.cancelled"),
      null: t("values.null"),
    }),
    [t],
  );

  return (
    <div className="space-y-4">
      <TabHeader title={t("title")} description={t("description")} />
      {isLoading ? (
        <ul
          aria-busy="true"
          aria-label={t("loadingList")}
          className={`${listCardClass} divide-y divide-gray-200 dark:divide-gray-700`}
        >
          {LOG_SKELETON_KEYS.map((key) => (
            <li key={key} className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-3 w-1/3" />
            </li>
          ))}
        </ul>
      ) : !logs.length ? (
        <div className="text-gray-600 dark:text-gray-300">{t("empty")}</div>
      ) : (
        <>
          <ul
            className={`${listCardClass} divide-y divide-gray-200 dark:divide-gray-700`}
          >
            {logs.map((log) => (
              <li key={log.id} className="flex flex-col gap-1 p-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-800 dark:text-gray-200">
                    <strong>{getUserLabel(log)}</strong>{" "}
                    {renderLogMessage(log, t)}
                  </span>

                  <span className="text-xs text-gray-400 dark:text-gray-200">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>

                {log.action === "UPDATE" && log.metadata?.changes && (
                  <ul className="mt-2 text-xs text-gray-600 dark:text-gray-200">
                    {Object.entries(log.metadata.changes).map(
                      ([field, { old, new: newVal }]) => (
                        <li key={field}>
                          <strong>
                            {fieldLabels[field as keyof typeof fieldLabels] ??
                              field}
                          </strong>
                          : "
                          {valueLabels[old as keyof typeof valueLabels] ?? old}"
                          → "
                          {valueLabels[newVal as keyof typeof valueLabels] ??
                            newVal}
                          "
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>

          {hasNextPage && (
            <div className="flex justify-center mt-4">
              <button
                type="button"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="px-3 py-2 bg-gray-200 dark:bg-gray-800 rounded disabled:opacity-50"
              >
                {isFetchingNextPage ? t("loading") : t("loadMore")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
