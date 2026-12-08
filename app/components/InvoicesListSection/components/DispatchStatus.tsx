"use client";

import { useTranslations } from "next-intl";
import { formatDate } from "@/lib/format-date";

type DispatchStatusProps = {
  dispatchedAt: string | null;
  dispatchChannel: "EMAIL" | "POST" | null;
};

/**
 * How the document left the house. Rendering the line even when nothing was
 * sent keeps every row the same height, so the list stays aligned.
 */
export function DispatchStatus({
  dispatchedAt,
  dispatchChannel,
}: DispatchStatusProps) {
  const t = useTranslations("invoicesList");

  if (!dispatchedAt) {
    return (
      <p className="text-xs text-gray-400 dark:text-gray-500">
        {t("notDispatched")}
      </p>
    );
  }

  const date = formatDate(dispatchedAt);

  return (
    <p className="text-xs text-gray-500 dark:text-gray-400">
      {dispatchChannel === "EMAIL"
        ? t("dispatchedByEmail", { date })
        : dispatchChannel === "POST"
          ? t("dispatchedByPost", { date })
          : t("dispatchedAt", { date })}
    </p>
  );
}
