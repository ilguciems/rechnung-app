"use client";

import { useTranslations } from "next-intl";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";
import { useWatch } from "react-hook-form";
import { eInvoiceReadiness } from "@/lib/einvoice/readiness";
import type { Company } from "@/lib/zod-schema";
import { SelectField } from "./SelectField";

type Props = {
  control: Control<Company>;
  register: UseFormRegister<Company>;
  errors: FieldErrors<Company>;
};

/**
 * The phase 7 rollout switch.
 *
 * `useWatch` lives here rather than in the form so that typing a phone number
 * re-renders this block and not every field of the company form. The switch only
 * unlocks once the seller holds what the e-invoice asks for, and the hint names
 * whatever is still missing.
 */
export function EInvoiceSwitch({ control, register, errors }: Props) {
  const t = useTranslations("company");
  const [ustId, steuernummer, contactPoint, phone, email, enabled] = useWatch({
    control,
    name: [
      "ustId",
      "steuernummer",
      "contactPoint",
      "phone",
      "email",
      "eInvoiceEnabled",
    ],
  });

  const { ready, missing } = eInvoiceReadiness({
    ustId,
    steuernummer,
    contactPoint,
    phone,
    email,
  });

  const fields = missing
    .map((requirement) => t(`eInvoiceRequirements.${requirement}`))
    .join(", ");
  const switchDisabled = !ready && !enabled;

  // Switching on is only allowed when the documents can be produced, but switching
  // off always is: a company that loses a field must be able to turn the feature
  // off instead of being stuck with a switch it cannot move.
  const hint = ready
    ? t("eInvoiceHint")
    : enabled
      ? t("eInvoiceMissingWhileOn", { fields })
      : t("eInvoiceMissing", { fields });

  return (
    <div className="my-3 rounded border border-gray-300 p-3 dark:border-gray-700">
      <div className="flex items-center gap-2">
        <input
          className="w-4 h-4"
          id="eInvoiceEnabled"
          type="checkbox"
          {...register("eInvoiceEnabled")}
          disabled={switchDisabled}
          aria-describedby="einvoice-hint einvoice-note"
        />
        <label
          htmlFor="eInvoiceEnabled"
          className={`text-sm text-gray-700 dark:text-gray-300 ${
            switchDisabled ? "cursor-not-allowed" : "cursor-pointer"
          }`}
        >
          {t("eInvoiceTitle")}
        </label>
      </div>
      <p
        id="einvoice-hint"
        className="mt-1 text-xs text-gray-600 dark:text-gray-400"
      >
        {hint}
      </p>
      <p
        id="einvoice-note"
        className="mt-1 text-xs text-gray-600 dark:text-gray-400"
      >
        {t("eInvoiceVoluntaryNote")}
      </p>
      {enabled && (
        <>
          <SelectField
            name="eInvoiceFormat"
            label={t("eInvoiceFormat")}
            className="mt-3"
            options={[
              { label: t("eInvoiceFormatHybrid"), value: "HYBRID" },
              { label: t("eInvoiceFormatBoth"), value: "BOTH" },
            ]}
            register={register}
            errors={errors}
          />
          <SelectField
            name="defaultCustomerIsBusiness"
            label={t("eInvoiceDefaultCustomerType")}
            className="mt-3"
            options={[
              {
                label: t("eInvoiceDefaultCustomerTypeBusiness"),
                value: "true",
              },
              {
                label: t("eInvoiceDefaultCustomerTypePrivate"),
                value: "false",
              },
            ]}
            setValueAs={(value) => value === "true" || value === true}
            register={register}
            errors={errors}
          />
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
            {t("eInvoiceDefaultCustomerTypeHint")}
          </p>
        </>
      )}
    </div>
  );
}
