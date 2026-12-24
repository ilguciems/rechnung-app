"use client";

import { useTranslations } from "next-intl";

const levels = [
  { id: 0, key: "stepInvoice" },
  { id: 1, key: "stepReminder", shortKey: "stepReminderShort" },
  { id: 2, key: "stepFirstDunning" },
  { id: 3, key: "stepSecondDunning" },
] as const;

export function EmailStepper({
  activeStepIndex,
  invoiceSentAt,
  lastReminderLevel,
}: {
  activeStepIndex: number;
  invoiceSentAt: string | null;
  lastReminderLevel: number | null;
}) {
  const t = useTranslations("invoicesList.sendEmail");

  return (
    <div className="border-b border-gray-200 bg-gray-50 px-4 pb-8 pt-4 dark:border-gray-700 dark:bg-gray-900 sm:px-16">
      <div className="relative mx-auto flex max-w-md items-start justify-between gap-1">
        <div className="absolute top-1.5 left-0 z-0 h-px w-full bg-gray-300 dark:bg-gray-700" />

        {levels.map((step, index) => {
          const isCompleted =
            index === 0 ? !!invoiceSentAt : index <= (lastReminderLevel || 0);
          const isCurrentAction = index === activeStepIndex;

          return (
            <div
              key={step.id}
              className="relative z-10 flex min-w-0 flex-1 flex-col items-center gap-2 sm:flex-none"
            >
              <div
                className={`h-3 w-3 shrink-0 rounded-full border-2 transition-all duration-500 motion-reduce:transition-none ${
                  isCompleted
                    ? "border-gray-950 bg-gray-950 dark:border-gray-100 dark:bg-gray-100"
                    : isCurrentAction
                      ? "animate-pulse border-gray-950 bg-white motion-reduce:animate-none dark:border-gray-100 dark:bg-gray-800"
                      : "border-gray-300 bg-gray-300 dark:border-gray-600 dark:bg-gray-600"
                }`}
              />

              <div className="flex w-full min-w-0 flex-col items-center text-center">
                <span
                  className={`block w-full text-[10px] leading-tight font-semibold wrap-break-word uppercase tracking-wide sm:w-auto sm:whitespace-nowrap ${
                    isCompleted || isCurrentAction
                      ? "text-gray-900 dark:text-gray-100"
                      : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  {"shortKey" in step ? (
                    <>
                      <span className="sm:hidden">{t(step.shortKey)}</span>
                      <span className="hidden sm:inline">{t(step.key)}</span>
                    </>
                  ) : (
                    t(step.key)
                  )}
                </span>
                {isCompleted && (
                  <span className="text-[9px] font-semibold leading-none text-emerald-700 dark:text-emerald-400">
                    {t("sent")}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
