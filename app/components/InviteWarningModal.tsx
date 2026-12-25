"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "./Button";
import Modal from "./Modal";

export function InviteWarningModal() {
  const t = useTranslations("inviteWarning");
  const [open, setOpen] = useState(true);

  if (!open) return null;

  return (
    <Modal
      title={t("title")}
      onClose={() => setOpen(false)}
      closeLabel={t("close")}
      size="md"
      footer={
        <Button type="button" onClick={() => setOpen(false)}>
          {t("understood")}
        </Button>
      }
    >
      <p className="text-sm text-gray-600 dark:text-gray-300">
        {t.rich("message", {
          br: () => <br />,
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
    </Modal>
  );
}
