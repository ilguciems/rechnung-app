"use client";

import { useTranslations } from "next-intl";
import type {
  InvoicePreviewCompany,
  InvoicePreviewData,
} from "@/hooks/useInvoicePreview";
import { DEFAULT_COUNTRY, getCountryName } from "@/lib/countries";
import { formatDate } from "@/lib/format-date";
import { getDisplayCompanyName } from "@/lib/legal-form";
import { getInvoicePaymentNote } from "@/lib/payment-note";
import { effectiveServiceDate } from "@/lib/pdf/service-date";
import { formatPhone } from "@/lib/phone-utils";
import { InvoiceItems, InvoiceTotals } from "./InvoicePreviewItems";

const senderLine = (company: InvoicePreviewCompany) => {
  const country =
    company.country === DEFAULT_COUNTRY
      ? ""
      : `, ${getCountryName(company.country)}`;
  return `${getDisplayCompanyName(company)}, ${company.street} ${company.houseNumber}, ${company.zipCode} ${company.city}${country}`;
};

export function InvoicePreviewSheet({ data }: { data: InvoicePreviewData }) {
  const t = useTranslations("invoicesList.preview");
  const company = data.companySnapshot;
  const isSubjectToVAT = company?.isSubjectToVAT ?? false;

  return (
    <article className="mx-auto w-full max-w-2xl rounded-lg bg-white p-4 text-gray-900 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {company?.logoUrl && (
          // biome-ignore lint/performance/noImgElement: the logo is a user asset of unknown size served as-is.
          <img
            src={company.logoUrl}
            alt=""
            className="max-h-16 w-auto max-w-40 object-contain"
          />
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:ml-auto sm:text-right">
          <dt className="text-gray-500">{t("invoiceNumber")}</dt>
          <dd className="font-medium">{data.invoiceNumber}</dd>
          <dt className="text-gray-500">{t("invoiceDate")}</dt>
          <dd className="font-medium">{formatDate(data.createdAt)}</dd>
          <dt className="text-gray-500">{t("serviceDate")}</dt>
          <dd className="font-medium">
            {formatDate(effectiveServiceDate(data))}
          </dd>
          {data.customerNumber && (
            <>
              <dt className="text-gray-500">{t("customerNumber")}</dt>
              <dd className="font-medium">{data.customerNumber}</dd>
            </>
          )}
        </dl>
      </div>

      {company && (
        <p className="mt-6 border-b border-gray-300 pb-2 text-[10px] text-gray-500">
          {senderLine(company)}
        </p>
      )}

      <address className="mt-4 space-y-0.5 text-sm not-italic">
        <p className="font-medium">{data.customerName}</p>
        <p>
          {data.customerStreet} {data.customerHouseNumber}
        </p>
        {data.customerAddressSupplement && (
          <p>{data.customerAddressSupplement}</p>
        )}
        <p>
          {data.customerZipCode} {data.customerCity}
        </p>
        {data.customerCountry !== DEFAULT_COUNTRY && (
          <p>{getCountryName(data.customerCountry)}</p>
        )}
        {data.customerVatId && (
          <p>
            {t("customerVatId")}: {data.customerVatId}
          </p>
        )}
      </address>

      <h3 className="mt-8 text-lg font-bold">
        {data.documentType === "STORNO"
          ? t("stornoHeading", { number: data.invoiceNumber })
          : t("invoiceHeading", { number: data.invoiceNumber })}
      </h3>
      {data.documentType === "STORNO" && data.stornoOf && (
        <p className="mt-1 text-sm text-gray-600">
          {t("stornoReference", {
            number: data.stornoOf.invoiceNumber,
            date: formatDate(data.stornoOf.createdAt),
          })}
        </p>
      )}
      {data.documentType === "INVOICE" && (
        <p className="mt-2 text-sm">
          {getInvoicePaymentNote({
            status: data.status,
            paidAtIssue: data.paidAtIssue,
            paymentMethod: data.paymentMethod,
          })}
        </p>
      )}

      <InvoiceItems
        items={data.items}
        isSubjectToVAT={isSubjectToVAT}
        taxTreatment={data.taxTreatment}
      />
      <InvoiceTotals
        items={data.items}
        isSubjectToVAT={isSubjectToVAT}
        taxTreatment={data.taxTreatment}
      />

      <p className="mt-6 text-sm font-bold">{t("thanks")}</p>

      {company && <PreviewCompanyFooter company={company} />}
    </article>
  );
}

function PreviewCompanyFooter({ company }: { company: InvoicePreviewCompany }) {
  const t = useTranslations("invoicesList.preview");

  return (
    <footer className="mt-8 grid grid-cols-1 gap-4 border-t border-gray-300 pt-4 text-[11px] text-gray-600 sm:grid-cols-3">
      <div>
        <p className="font-bold text-gray-900">
          {getDisplayCompanyName(company)}
        </p>
        <p>
          {company.street} {company.houseNumber}
          {company.addressSupplement && `, ${company.addressSupplement}`}
        </p>
        <p>
          {company.zipCode} {company.city}
          {company.country !== DEFAULT_COUNTRY &&
            `, ${getCountryName(company.country)}`}
        </p>
      </div>

      <div>
        <p className="mb-1 font-bold text-gray-900">{t("contact")}</p>
        {company.phone && <p>Tel: {formatPhone(company.phone)}</p>}
        {company.email && <p>E-Mail: {company.email}</p>}
        {company.ustId ? (
          <p>USt-IdNr: {company.ustId}</p>
        ) : (
          company.steuernummer && <p>Steuernummer: {company.steuernummer}</p>
        )}
        {company.handelsregisternummer && (
          <p>HrNr: {company.handelsregisternummer}</p>
        )}
      </div>

      {company.bank && company.iban && company.bic && (
        <div>
          <p className="mb-1 font-bold text-gray-900">{t("bank")}</p>
          <p>{company.bank}</p>
          <p>IBAN: {company.iban}</p>
          <p>BIC: {company.bic}</p>
        </div>
      )}
    </footer>
  );
}
