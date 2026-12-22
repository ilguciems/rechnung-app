"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

export function InviteWarningModal() {
  const t = useTranslations("inviteWarning");
  const [open, setOpen] = useState(true);
  const titleId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    document.body.style.overflow = "hidden";
    buttonRef.current?.focus();

    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 dark:bg-gray-950/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          return;
        }
        if (event.key === "Tab") {
          event.preventDefault();
          buttonRef.current?.focus();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-lg dark:border-gray-700 dark:bg-gray-800">
        <h2
          id={titleId}
          className="text-lg font-semibold text-gray-900 dark:text-gray-100"
        >
          {t("title")}
        </h2>

        <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
          {t.rich("message", {
            br: () => <br />,
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>

        <div className="mt-6 flex justify-end">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md bg-gray-950 px-4 py-2 text-sm text-white transition-colors hover:bg-gray-800 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300"
          >
            {t("understood")}
          </button>
        </div>
      </div>
    </div>
  );
}
