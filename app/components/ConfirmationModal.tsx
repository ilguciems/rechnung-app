"use client";

import { useTranslations } from "next-intl";
import { Button } from "./Button";
import Modal from "./Modal";

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "default" | "danger";
  isPending?: boolean;
  children?: React.ReactNode;
}

export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  cancelText,
  tone = "default",
  isPending = false,
  children,
}: ConfirmationModalProps) {
  const t = useTranslations("confirmationModal");

  if (!isOpen) return null;

  return (
    <Modal
      title={title}
      onClose={onClose}
      closeLabel={t("close")}
      closeDisabled={isPending}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isPending}
          >
            {cancelText || t("cancel")}
          </Button>
          <Button
            type="button"
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={isPending}
          >
            {isPending ? t("loading") : confirmText || t("confirm")}
          </Button>
        </>
      }
    >
      {description && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {description}
        </p>
      )}
      {children && <div className="mt-4 space-y-3">{children}</div>}
    </Modal>
  );
}
