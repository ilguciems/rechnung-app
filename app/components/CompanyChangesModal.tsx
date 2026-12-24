"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import {
  type CompanyFieldChange,
  formatCompanyFieldValue,
} from "@/lib/company-display";
import { Button } from "./Button";
import Modal from "./Modal";

type Props = {
  changes: CompanyFieldChange[];
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function CompanyChangesModal({
  changes,
  isPending,
  onCancel,
  onConfirm,
}: Props) {
  const t = useTranslations("company");
  const translate = t as unknown as (key: string) => string;
  const descriptionId = useId();

  return (
    <Modal
      title={t("changeModal.title")}
      closeLabel={t("changeModal.close")}
      closeDisabled={isPending}
      describedBy={descriptionId}
      onClose={onCancel}
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={isPending}
          >
            {t("changeModal.cancel")}
          </Button>
          <Button type="button" onClick={onConfirm} loading={isPending}>
            {isPending ? t("saving") : t("changeModal.confirm")}
          </Button>
        </>
      }
    >
      <p
        id={descriptionId}
        className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
      >
        {t("changeModal.warning")}
      </p>

      <dl className="space-y-3">
        {changes.map((change) => (
          <div key={change.field}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
              {t(`view.labels.${change.field}`)}
            </dt>
            <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100">
              <span className="block text-gray-600 dark:text-gray-300">
                {t("changeModal.from")}:{" "}
                {formatCompanyFieldValue(change.field, change.from, translate, {
                  maskIban: true,
                })}
              </span>
              <span className="block font-medium">
                {t("changeModal.to")}:{" "}
                {formatCompanyFieldValue(change.field, change.to, translate, {
                  maskIban: true,
                })}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
