"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { IconButton } from "./IconButton";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SIZES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
  "2xl": "max-w-3xl",
} as const;

export type ModalSize = keyof typeof SIZES;

type ModalProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Accessible name of the close control. */
  closeLabel: string;
  onClose: () => void;
  closeDisabled?: boolean;
  size?: ModalSize;
  footer?: ReactNode;
  bodyClassName?: string;
  describedBy?: string;
  children: ReactNode;
};

/**
 * Shared modal shell: backdrop, focus trap, Escape, scroll lock and focus
 * restoration. Pages render it only while the dialog is open.
 */
export default function Modal({
  title,
  subtitle,
  closeLabel,
  onClose,
  closeDisabled = false,
  size = "md",
  footer,
  bodyClassName = "min-h-0 flex-1 overflow-y-auto px-6 py-4",
  describedBy,
  children,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";

    const focusables =
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first =
      Array.from(focusables ?? []).find(
        (element) => element !== closeRef.current,
      ) ?? closeRef.current;
    (first ?? panelRef.current)?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = "";
      if (previousFocus?.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!closeDisabled) onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const focusables =
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);

    if (!focusables?.length) {
      event.preventDefault();
      panelRef.current?.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const inside = !!active && panelRef.current?.contains(active);

    if (event.shiftKey) {
      if (active === first || !inside) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !inside) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-300 flex items-end justify-center bg-gray-950/50 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`flex max-h-[92dvh] w-full ${SIZES[size]} flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl outline-none sm:max-h-[90vh] sm:rounded-2xl dark:border-gray-700 dark:bg-gray-800`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="wrap-break-word text-sm font-semibold uppercase tracking-wide"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="wrap-break-word text-xs text-gray-600 dark:text-gray-300">
                {subtitle}
              </p>
            )}
          </div>
          <IconButton
            ref={closeRef}
            label={closeLabel}
            size="sm"
            onClick={onClose}
            disabled={closeDisabled}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        </div>

        <div className={bodyClassName}>{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
