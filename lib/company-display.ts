import { getCountryName } from "@/lib/countries";
import type { Company } from "@/lib/zod-schema";

export type CompanyField = keyof Company;

export const LEGAL_FORMS = [
  "KLEINGEWERBE",
  "FREIBERUFLER",
  "GBR",
  "EINZELKAUFMANN",
  "OHG",
  "KG",
  "GMBH_CO_KG",
  "GMBH",
  "UG",
  "AG",
  "KGaA",
  "SE",
  "EWIV",
] as const;

export const COMPANY_VIEW_SECTIONS = [
  {
    id: "address",
    fields: [
      "name",
      "legalForm",
      "street",
      "houseNumber",
      "addressSupplement",
      "zipCode",
      "city",
      "country",
    ],
  },
  { id: "contact", fields: ["phone", "email", "contactPoint"] },
  { id: "bank", fields: ["bank", "iban", "bic"] },
  {
    id: "tax",
    fields: [
      "steuernummer",
      "ustId",
      "handelsregisternummer",
      "isSubjectToVAT",
      "firstTaxRate",
      "secondTaxRate",
    ],
  },
  {
    id: "eInvoice",
    fields: ["eInvoiceEnabled", "eInvoiceFormat", "defaultCustomerIsBusiness"],
  },
] as const satisfies readonly {
  id: string;
  fields: readonly CompanyField[];
}[];

export function maskIban(value: string): string {
  const compact = value.replace(/\s+/g, "");

  if (compact.length <= 8) return value;

  return `${compact.slice(0, 4)} **** **** ${compact.slice(-4)}`;
}

type Translate = (key: string) => string;

export function formatCompanyFieldValue(
  field: CompanyField,
  value: unknown,
  t: Translate,
  options: { maskIban?: boolean } = {},
): string {
  if (value === null || value === undefined || value === "") {
    return t("view.emptyValue");
  }

  if (field === "country") return getCountryName(String(value));
  if (field === "legalForm") return t(`legalForms.${String(value)}`);
  if (field === "eInvoiceFormat") {
    return value === "BOTH"
      ? t("eInvoiceFormatBoth")
      : t("eInvoiceFormatHybrid");
  }
  if (field === "defaultCustomerIsBusiness") {
    return value
      ? t("eInvoiceDefaultCustomerTypeBusiness")
      : t("eInvoiceDefaultCustomerTypePrivate");
  }
  if (typeof value === "boolean") return value ? t("view.yes") : t("view.no");
  if (field === "firstTaxRate" || field === "secondTaxRate") {
    return `${String(value)} %`;
  }
  if (field === "iban" && options.maskIban) return maskIban(String(value));

  return String(value);
}

export type CompanyFieldChange = {
  field: CompanyField;
  from: Company[CompanyField];
  to: Company[CompanyField];
};

const comparable = (value: unknown): string => {
  if (value === null || value === undefined) return "";

  return String(value);
};

/** Only fields whose value really differs from the stored company end up here. */
export function diffCompanyPayload(
  previous: Company,
  payload: Partial<Company>,
): CompanyFieldChange[] {
  return (Object.keys(payload) as CompanyField[]).flatMap((field) => {
    const next = payload[field];

    if (next === undefined) return [];

    const before = previous[field];

    if (comparable(before) === comparable(next)) return [];

    return [{ field, from: before, to: next as Company[CompanyField] }];
  });
}
