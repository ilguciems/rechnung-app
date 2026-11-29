import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { dotts, getPaginationSlots } from "./pagination-slots";

type PaginationProps = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  /** Disables every button, e.g. while the next page is still loading. */
  disabled?: boolean;
};

export default function Pagination({
  page,
  totalPages,
  onChange,
  disabled = false,
}: PaginationProps) {
  const uniqueId = useId();
  const pages = getPaginationSlots(page, totalPages);
  const t = useTranslations("admin.pagination");

  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  const baseCircle =
    "w-10 h-10 flex items-center justify-center rounded-full text-sm font-semibold transition-all";

  return (
    <nav className="flex items-center justify-center gap-2 my-4">
      <button
        type="button"
        aria-label={t("previousPage")}
        onClick={() => !isFirst && onChange(page - 1)}
        disabled={disabled || isFirst}
        className={`${baseCircle} ${
          disabled || isFirst
            ? "bg-gray-100 text-gray-400 cursor-not-allowed dark:bg-gray-800 dark:text-gray-600"
            : "bg-gray-950 text-white hover:bg-gray-800 cursor-pointer shadow-sm dark:bg-white dark:text-black dark:hover:bg-gray-200"
        }`}
      >
        <ChevronLeft className="w-5 h-5" aria-hidden="true" />
      </button>
      <div className="flex items-center gap-1">
        {pages.map((p: number | string, i: number) => {
          if (p === dotts) {
            return (
              <span
                key={
                  i < pages.length / 2
                    ? `${uniqueId}-dot-left`
                    : `${uniqueId}-dot-right`
                }
                className="w-10 text-center text-gray-400 font-bold select-none"
              >
                {dotts}
              </span>
            );
          }

          const isActive = p === page;

          return (
            <button
              type="button"
              key={`${uniqueId}-page-${p}`}
              onClick={() => onChange(p as number)}
              disabled={disabled}
              className={`${baseCircle} ${
                isActive
                  ? "bg-gray-950 text-white shadow-md scale-110 z-10 dark:bg-white dark:text-black"
                  : "bg-transparent text-black hover:bg-gray-100 cursor-pointer dark:text-white dark:hover:bg-gray-800"
              } ${disabled && !isActive ? "cursor-not-allowed opacity-60" : ""}`}
            >
              {p}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={t("nextPage")}
        onClick={() => !isLast && onChange(page + 1)}
        disabled={disabled || isLast}
        className={`${baseCircle} ${
          disabled || isLast
            ? "bg-gray-100 text-gray-400 cursor-not-allowed dark:bg-gray-800 dark:text-gray-600"
            : "bg-gray-950 text-white hover:bg-gray-800 cursor-pointer shadow-sm dark:bg-white dark:text-black dark:hover:bg-gray-200"
        }`}
      >
        <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </button>
    </nav>
  );
}
