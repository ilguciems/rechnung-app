"use client";

import { useTheme } from "@teispace/next-themes";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";

import { Button } from "@/app/components/Button";
import { Skeleton } from "@/app/components/Skeleton";
import { describeChartWindow, getChartWindow } from "@/lib/chart-window";

export type Recharts = typeof import("recharts");

type ChartLibrary =
  | { status: "loading" }
  | { status: "ready"; recharts: Recharts }
  | { status: "failed" };

const CHART_BAR_HEIGHTS = ["40%", "70%", "45%", "80%", "30%", "60%"];

function ChartLoader({
  onRetry,
  children,
}: {
  onRetry: () => void;
  children: (recharts: Recharts, dark: boolean) => ReactNode;
}) {
  const t = useTranslations("organization.statistics");
  const { theme } = useTheme();
  const [library, setLibrary] = useState<ChartLibrary>({ status: "loading" });

  // recharts is the heaviest dependency of this page and the charts sit below
  // the fold, so it is fetched after mount instead of shipped with the route.
  useEffect(() => {
    let cancelled = false;

    import("recharts")
      .then((module) => {
        if (!cancelled) setLibrary({ status: "ready", recharts: module });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Failed to load recharts", error);
        setLibrary({ status: "failed" });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (library.status === "loading") {
    return (
      <div role="status" aria-live="polite" className="h-full w-full">
        <span className="sr-only">{t("chartLoading")}</span>
        <div
          aria-hidden="true"
          className="flex h-full w-full items-end justify-between gap-4 px-6 pt-6"
        >
          {CHART_BAR_HEIGHTS.map((height, index) => (
            <Skeleton
              key={CHART_BAR_HEIGHTS[index]}
              rounded="none"
              className="w-full rounded-t-lg"
              style={{ height }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (library.status === "failed") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
        <p role="alert" className="text-sm text-gray-500 dark:text-gray-300">
          {t("chartLoadError")}
        </p>
        <Button size="sm" onClick={onRetry}>
          {t("chartRetry")}
        </Button>
      </div>
    );
  }

  return <>{children(library.recharts, theme === "dark")}</>;
}

function ChartPageButton({
  label,
  direction,
  disabled,
  onClick,
}: {
  label: string;
  direction: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white sm:size-9 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 dark:disabled:hover:bg-gray-800"
    >
      <Icon className="size-5 sm:size-4" aria-hidden="true" />
    </button>
  );
}

type ChartMonth = {
  month: string;
  monthKey: string;
};

type MonthlyChartProps<T extends ChartMonth> = {
  title: string;
  data: T[];
  page: number;
  onPageChange: (page: number) => void;
  children: (recharts: Recharts, dark: boolean, visible: T[]) => ReactNode;
};

/**
 * Frame shared by the monthly charts: title with the window pager and the
 * lazily loaded recharts module. The page itself stays with the caller, so
 * every chart follows the same six-month window.
 */
export function MonthlyChart<T extends ChartMonth>({
  title,
  data,
  page,
  onPageChange,
  children,
}: MonthlyChartProps<T>) {
  const t = useTranslations("organization.statistics");
  const [attempt, setAttempt] = useState(0);
  const { visible, canPrev, canNext } = getChartWindow(data, page);
  const windowLabel = describeChartWindow(visible);
  const pageable = canPrev || canNext;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="text-lg font-semibold">{title}</h3>
        <div
          className={`ml-auto flex items-center gap-2 ${
            pageable ? "w-full justify-between sm:w-auto sm:justify-end" : ""
          }`}
        >
          {pageable && (
            <ChartPageButton
              label={t("previousMonths")}
              direction="prev"
              disabled={!canPrev}
              onClick={() => onPageChange(page - 1)}
            />
          )}
          <p
            aria-live="polite"
            className="min-w-0 text-center text-xs text-gray-500 tabular-nums sm:min-w-36 dark:text-gray-300"
          >
            {windowLabel}
          </p>
          {pageable && (
            <ChartPageButton
              label={t("nextMonths")}
              direction="next"
              disabled={!canNext}
              onClick={() => onPageChange(page + 1)}
            />
          )}
        </div>
      </div>
      <div className="relative h-80 min-h-0">
        {/* A failed import cannot be retried in place, so remounting the loader
            restarts the effect that fetches recharts. */}
        <ChartLoader
          key={attempt}
          onRetry={() => setAttempt((current) => current + 1)}
        >
          {(recharts, dark) => children(recharts, dark, visible)}
        </ChartLoader>
      </div>
    </div>
  );
}
