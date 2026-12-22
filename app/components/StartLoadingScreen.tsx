"use client";
import { useTranslations } from "next-intl";

export default function StartLoadingScreen() {
  const t = useTranslations("startLoading");

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-white dark:bg-gray-900 z-300">
      <div className="flex flex-col items-center gap-4">
        <div className="flex gap-2">
          <span className="w-3 h-3 bg-blue-600 rounded-full animate-bounce motion-reduce:animate-none [animation-delay:0ms]"></span>
          <span className="w-3 h-3 bg-blue-600 rounded-full animate-bounce motion-reduce:animate-none [animation-delay:150ms]"></span>
          <span className="w-3 h-3 bg-blue-600 rounded-full animate-bounce motion-reduce:animate-none [animation-delay:300ms]"></span>
        </div>
        <p
          aria-live="polite"
          className="text-gray-700 dark:text-gray-300 font-medium"
        >
          {t("title")}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400 animate-pulse motion-reduce:animate-none">
          {t("helper")}
        </p>
      </div>
    </div>
  );
}
