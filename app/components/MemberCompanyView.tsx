"use client";

import { Pencil } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { useCompany } from "@/hooks";
import {
  COMPANY_VIEW_SECTIONS,
  formatCompanyFieldValue,
} from "@/lib/company-display";
import type { Company } from "@/lib/zod-schema";
import { Button } from "./Button";

type Props = {
  company?: Company;
  /** When set, the admin can switch the read-only view into the edit form. */
  onEdit?: () => void;
  editButtonRef?: RefObject<HTMLButtonElement | null>;
  /** When set, the admin can open the logo upload page. */
  onEditLogo?: () => void;
};

export default function MemberCompanyView({
  company: providedCompany,
  onEdit,
  editButtonRef,
  onEditLogo,
}: Props = {}) {
  const { data: loadedCompany } = useCompany();
  const company = providedCompany ?? loadedCompany;
  const t = useTranslations("company");
  const translate = t as unknown as (key: string) => string;

  if (!company) return null;

  return (
    <section
      aria-labelledby="company-details-heading"
      className="rounded-lg border border-gray-200 p-6 dark:border-gray-700"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {company.logoUrl && (
              <Image
                src={company.logoUrl}
                width={180}
                height={100}
                alt={t("view.logoAlt")}
                style={{ objectFit: "contain" }}
                quality={80}
                className="h-10 w-auto p-0"
              />
            )}
            {onEditLogo && (
              <Button type="button" variant="secondary" onClick={onEditLogo}>
                {company.logoUrl ? t("view.editLogo") : t("view.addLogo")}
              </Button>
            )}
          </div>
          <h2
            id="company-details-heading"
            className="text-lg font-semibold text-gray-900 dark:text-white"
          >
            {t("view.title")}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {onEdit ? t("view.editHint") : t("view.memberHint")}
          </p>
        </div>
        {onEdit && (
          <Button
            ref={editButtonRef}
            type="button"
            variant="primary"
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t("view.edit")}
          </Button>
        )}
      </div>

      <div className="space-y-6">
        {COMPANY_VIEW_SECTIONS.map((section) => (
          <div key={section.id}>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {t(`view.sections.${section.id}`)}
            </h3>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {section.fields.map((field) => (
                <div key={field} className="space-y-1">
                  <dt className="text-xs font-medium uppercase tracking-wide text-gray-600 dark:text-gray-300">
                    {t(`view.labels.${field}`)}
                  </dt>
                  <dd className="wrap-break-word text-sm text-gray-900 dark:text-gray-100">
                    {formatCompanyFieldValue(field, company[field], translate, {
                      maskIban: true,
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
