"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCompany } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import { InvoiceSection, PageLoader } from "./";

export default function NewInvoicePage() {
  const t = useTranslations("invoice");
  const router = useRouter();
  const { data: company, isLoading } = useCompany();

  // Mount the form only once the company is available so its initial values
  // already carry the company's tax and customer defaults.
  if (isLoading || !company) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <PageLoader label={t("loading")} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <InvoiceSection
        company={company}
        onCreated={() => router.push(APP_ROUTES.INVOICES)}
      />
    </div>
  );
}
