"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef } from "react";

type LoadingDialogProps = {
  open?: boolean;
  title: string;
  helper?: string;
};

export default function LoadingDialog({
  open = true,
  title,
  helper,
}: LoadingDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = "";
      if (previousFocus?.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-300 flex items-center justify-center bg-gray-950/50 p-4 backdrop-blur-sm">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-labelledby={titleId}
        aria-describedby={helper ? `${titleId}-helper` : undefined}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault();
            panelRef.current?.focus();
          }
        }}
        className="flex w-full max-w-sm flex-col items-center gap-2 rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-2xl outline-none dark:border-gray-700 dark:bg-gray-800"
      >
        <Loader2
          className="h-8 w-8 animate-spin text-gray-900 motion-reduce:animate-none dark:text-gray-100"
          aria-hidden="true"
        />
        <p
          id={titleId}
          className="text-sm font-semibold text-gray-900 dark:text-gray-100"
        >
          {title}
        </p>
        {helper && (
          <p
            id={`${titleId}-helper`}
            className="text-xs text-gray-600 dark:text-gray-300"
          >
            {helper}
          </p>
        )}
      </div>
    </div>
  );
}
