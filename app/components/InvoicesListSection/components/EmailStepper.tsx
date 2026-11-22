"use client";

const levels = [
  { id: 0, label: "Rechnung" },
  { id: 1, label: "Zahlungserinnerung", shortLabel: "Erinnerung" },
  { id: 2, label: "1. Mahnung" },
  { id: 3, label: "2. Mahnung" },
];

export function EmailStepper({
  activeStepIndex,
  invoiceSentAt,
  lastReminderLevel,
}: {
  activeStepIndex: number;
  invoiceSentAt: string | null;
  lastReminderLevel: number | null;
}) {
  return (
    <div className="px-4 pb-8 pt-2 bg-slate-50/50 dark:bg-gray-900 border-b border-slate-100 sm:px-16">
      <div className="flex items-start justify-between relative gap-1 max-w-md mx-auto">
        <div className="absolute top-1.5 left-0 w-full h-1px bg-slate-200 z-0" />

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
                className={`w-3 h-3 shrink-0 rounded-full border-2 transition-all duration-500 ${
                  isCompleted
                    ? "bg-gray-950 border-black shadow-[0_0_0_4px_rgba(0,0,0,0.05)] dark:bg-white dark:border-gray-300 dark:shadow-[0_0_0_4px_rgba(255,255,255,0.1)]"
                    : isCurrentAction
                      ? "bg-white border-black animate-pulse shadow-[0_0_0_4px_rgba(0,0,0,0.1)]"
                      : "bg-slate-200 border-slate-200"
                }`}
              />

              <div className="flex w-full min-w-0 flex-col items-center text-center">
                <span
                  className={`block w-full text-[8px] leading-tight font-black wrap-break-word uppercase tracking-tighter sm:w-auto sm:text-[9px] sm:whitespace-nowrap dark:font-medium ${
                    isCompleted || isCurrentAction
                      ? "text-black dark:text-gray-100"
                      : "text-slate-400 dark:text-gray-600"
                  }`}
                >
                  {step.shortLabel ? (
                    <>
                      <span className="sm:hidden">{step.shortLabel}</span>
                      <span className="hidden sm:inline">{step.label}</span>
                    </>
                  ) : (
                    step.label
                  )}
                </span>
                {isCompleted && (
                  <span className="text-[8px] text-emerald-600 font-bold leading-none">
                    VERSENDET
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
