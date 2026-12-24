"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  useReducedMotion,
} from "motion/react";
import * as m from "motion/react-m";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useCompany, useSaveCompany } from "@/hooks";
import {
  type CompanyFieldChange,
  diffCompanyPayload,
  LEGAL_FORMS,
} from "@/lib/company-display";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import { formatPhone } from "@/lib/phone-utils";
import {
  type Company,
  companySchema,
  HANDELSREGISTER_REQUIRED_FORMS,
  VAT_REQUIRED_FORMS,
} from "@/lib/zod-schema";
import CompanyChangesModal from "./CompanyChangesModal";
import { CountrySelect } from "./CountrySelect";
import { EInvoiceSwitch } from "./EInvoiceSwitch";
import Input from "./Input";
import { SelectField } from "./SelectField";

export default function CompanySection({
  onCreated,
  onCancel,
  onSaved,
  onDirtyChange,
}: {
  /** Called after a new company was stored; edits leave it untouched. */
  onCreated?: () => void;
  onCancel?: () => void;
  /** Called after the saved changes were confirmed and stored. */
  onSaved?: () => void;
  /** Lets the page warn before leaving with unsaved edits. */
  onDirtyChange?: (isDirty: boolean) => void;
} = {}) {
  const t = useTranslations("company");
  const [pendingSave, setPendingSave] = useState<{
    payload: Partial<Company>;
    changes: CompanyFieldChange[];
  } | null>(null);
  // Signals the focus step in the effect below without forcing a re-render.
  const vatToggledByUser = useRef(false);
  const prefersReducedMotion = useReducedMotion();

  const legalFormsOptions = LEGAL_FORMS.map((value) => ({
    label: t(`legalForms.${value}`),
    value,
  }));

  // Load company
  const { data: company } = useCompany();
  // Save company
  const saveCompany = useSaveCompany(company);

  // Initialize form
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting, isSubmitted, isDirty, dirtyFields },
    watch,
    setValue,
    reset,
    clearErrors,
    setFocus,
    getValues,
    trigger,
  } = useForm<Company>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: "",
      street: "",
      city: "",
      zipCode: "",
      houseNumber: "",
      addressSupplement: "",
      country: DEFAULT_COUNTRY,
      phone: "",
      email: "",
      contactPoint: "",
      iban: "",
      bic: "",
      bank: "",
      isSubjectToVAT: false,
      firstTaxRate: null,
      secondTaxRate: null,
      logoUrl: "",
      legalForm: "KLEINGEWERBE",
      steuernummer: "",
      ustId: "",
      handelsregisternummer: "",
      eInvoiceEnabled: false,
      eInvoiceFormat: "HYBRID",
      defaultCustomerIsBusiness: true,
    },
  });

  const legalForm = watch("legalForm");
  const isSubjectToVAT = watch("isSubjectToVAT");
  const isVatRequired = VAT_REQUIRED_FORMS.includes(legalForm);
  const isHandelsregisterRequired =
    HANDELSREGISTER_REQUIRED_FORMS.includes(legalForm);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // The schema compares the IBAN and BIC with the country, and a resolver only
  // re-checks the field that changed. The country picker sets its value
  // programmatically, so the dependent checks are re-run here — nothing to
  // report before the first submit.
  const country = watch("country");

  useEffect(() => {
    if (!country || !isSubmitted) return;

    void trigger(["iban", "bic"]);
  }, [country, isSubmitted, trigger]);

  const handleVatToggle = (e: React.ChangeEvent<HTMLInputElement>) => {
    vatToggledByUser.current = true;

    setValue("isSubjectToVAT", e.target.checked, {
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  useEffect(() => {
    // Only a legal form that mandates VAT forces the switch on; all other
    // forms may opt in voluntarily and keep what the user chose.
    if (!isVatRequired || getValues("isSubjectToVAT")) return;

    setValue("isSubjectToVAT", true, {
      shouldDirty: true,
      shouldTouch: true,
    });
  }, [isVatRequired, getValues, setValue]);

  useEffect(() => {
    if (!isHandelsregisterRequired) {
      clearErrors("handelsregisternummer");
    }
  }, [clearErrors, isHandelsregisterRequired]);

  useEffect(() => {
    if (!company || isDirty) return;

    reset({
      ...company,
      phone: formatPhone(company.phone),
      firstTaxRate: company.isSubjectToVAT ? company.firstTaxRate || 19 : null,
      secondTaxRate: company.isSubjectToVAT ? company.secondTaxRate || 7 : null,
    });
  }, [company, isDirty, reset]);

  useEffect(() => {
    if (!isSubjectToVAT) {
      if (getValues("firstTaxRate") !== null) {
        setValue("firstTaxRate", null);
      }
      if (getValues("secondTaxRate") !== null) {
        setValue("secondTaxRate", null);
      }
      clearErrors(["firstTaxRate", "secondTaxRate"]);
      return;
    }
    const first = company?.firstTaxRate ?? 19;
    const second = company?.secondTaxRate ?? 7;
    if (!getValues("firstTaxRate")) {
      setValue("firstTaxRate", first);
    }

    if (!getValues("secondTaxRate")) {
      setValue("secondTaxRate", second);
    }
    if (vatToggledByUser.current) {
      setFocus("firstTaxRate");
      vatToggledByUser.current = false;
    }
  }, [
    isSubjectToVAT,
    company?.firstTaxRate,
    company?.secondTaxRate,
    setValue,
    getValues,
    clearErrors,
    setFocus,
  ]);

  // Submit
  const onSubmit = handleSubmit(async (data) => {
    const payload: Partial<Company> = {};

    for (const key of Object.keys(dirtyFields)) {
      payload[key as keyof Company] = data[
        key as keyof Company
      ] as unknown as undefined;
    }

    payload.firstTaxRate = isSubjectToVAT ? data.firstTaxRate : null;
    payload.secondTaxRate = isSubjectToVAT ? data.secondTaxRate : null;

    if (!company) {
      try {
        await saveCompany.mutateAsync(payload);
        onCreated?.();
      } catch {
        // useSaveCompany already shows the toast and rolls the cache back.
      }
      return;
    }

    const changes = diffCompanyPayload(company, payload);

    if (changes.length === 0) {
      onSaved?.();
      return;
    }

    setPendingSave({ payload, changes });
  });

  const confirmSave = async () => {
    const payload = pendingSave?.payload;
    if (!payload) return;

    try {
      await saveCompany.mutateAsync(payload);
      setPendingSave(null);
      onSaved?.();
    } catch {
      setPendingSave(null);
    }
  };

  return (
    <>
      <section
        aria-labelledby="company-section"
        className="p-4 mb-6 rounded-xl shadow bg-gray-100 dark:bg-gray-950 dark:text-white"
      >
        <h2 id="company-section" className="text-lg font-bold mb-4">
          {company ? t("editTitle") : t("newTitle")}
        </h2>
        <form onSubmit={onSubmit}>
          <div className="grid grid-cols-2 gap-3">
            <Input<Company>
              name="name"
              label={t("name")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <SelectField<Company>
              className="col-span-2 sm:col-span-1"
              name="legalForm"
              label={t("legalForm")}
              options={legalFormsOptions}
              register={register}
              deps={["handelsregisternummer"]}
              errors={errors}
            />
            <Input<Company>
              name="street"
              label={t("street")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="houseNumber"
              label={t("houseNumber")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="addressSupplement"
              label={t("addressSupplement")}
              className="col-span-2"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="zipCode"
              label={t("zip")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="city"
              label={t("city")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <CountrySelect
              name="country"
              label={t("country")}
              control={control}
              setValue={setValue}
              errors={errors}
              className="col-span-2"
            />
            <Input<Company>
              name="phone"
              type="phone"
              label={t("phone")}
              className="col-span-2 sm:col-span-1"
              setValue={setValue}
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="email"
              label={t("email")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
              type="email"
            />
            <Input<Company>
              name="contactPoint"
              label={t("contactPoint")}
              className="col-span-2"
              register={register}
              errors={errors}
              hint={t("contactPointNote")}
              aria-describedby="contactPoint-hint"
            />
            <Input<Company>
              name="bank"
              label={t("bank")}
              className="col-span-2"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="iban"
              type="iban"
              label={t("iban")}
              className="col-span-2 sm:col-span-1"
              setValue={setValue}
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="bic"
              label={t("bic")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="handelsregisternummer"
              label={t("registrationNumber")}
              className="col-span-2"
              register={register}
              errors={errors}
            />
            <Input<Company>
              name="steuernummer"
              label={t("taxNumber")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
              aria-describedby="ustId-hint"
            />
            <Input<Company>
              name="ustId"
              label={t("vatId")}
              className="col-span-2 sm:col-span-1"
              register={register}
              errors={errors}
              hint={t("taxNote")}
              aria-describedby="ustId-hint"
              deps={["steuernummer"]}
            />
          </div>
          <div className="my-3 rounded border border-gray-300 p-3 dark:border-gray-700">
            <div className="flex items-center gap-2">
              <input
                className="w-4 h-4"
                id="isSubjectToVAT"
                type="checkbox"
                {...register("isSubjectToVAT", {
                  onChange: handleVatToggle,
                })}
                aria-controls="vat-rate-fields"
                aria-expanded={isSubjectToVAT}
                disabled={isVatRequired}
              />
              <label
                htmlFor="isSubjectToVAT"
                className="text-sm text-gray-700 dark:text-gray-300"
              >
                {isVatRequired ? t("vatLiable") : t("myCompanyVatLiable")}
              </label>
            </div>
            <LazyMotion features={domAnimation}>
              <AnimatePresence initial={false}>
                {isSubjectToVAT && (
                  <m.div
                    id="vat-rate-fields"
                    key="vat-fields"
                    className="mt-3 grid grid-cols-2 gap-3"
                    aria-live="polite"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.3, ease: "easeInOut" }
                    }
                  >
                    <Input<Company>
                      name="firstTaxRate"
                      label="Erster Steuersatz in %"
                      className="col-span-2 sm:col-span-1"
                      inputMode="decimal"
                      step="0.01"
                      type="number"
                      register={register}
                      errors={errors}
                    />
                    <Input<Company>
                      name="secondTaxRate"
                      label={t("secondTaxRate")}
                      className="col-span-2 sm:col-span-1"
                      inputMode="decimal"
                      step="0.01"
                      type="number"
                      register={register}
                      errors={errors}
                    />
                  </m.div>
                )}
              </AnimatePresence>
            </LazyMotion>
          </div>
          <EInvoiceSwitch
            control={control}
            register={register}
            errors={errors}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="px-3 py-1 bg-blue-600 text-white rounded-md flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed min-w-40 cursor-pointer hover:bg-blue-700"
              disabled={isSubmitting || saveCompany.isPending || !isDirty}
            >
              {saveCompany.isPending || isSubmitting ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <span>{t("save")}</span>
              )}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isSubmitting || saveCompany.isPending}
                className="cursor-pointer px-3 py-1 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-70 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-900"
              >
                {t("cancel")}
              </button>
            )}
          </div>
        </form>
      </section>
      {pendingSave && (
        <CompanyChangesModal
          changes={pendingSave.changes}
          isPending={saveCompany.isPending}
          onCancel={() => setPendingSave(null)}
          onConfirm={confirmSave}
        />
      )}
    </>
  );
}
