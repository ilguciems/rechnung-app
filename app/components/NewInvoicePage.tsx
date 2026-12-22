"use client";

import { useRouter } from "next/navigation";
import { useCompany } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import { InvoiceSection, StartLoadingScreen } from "./";

export default function NewInvoicePage() {
  const router = useRouter();
  const { data: company, isLoading } = useCompany();

  // The form resets when the company arrives; wait for it so a fast typist
  // does not lose the first fields to that reset.
  if (isLoading || !company) {
    return <StartLoadingScreen />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <InvoiceSection onCreated={() => router.push(APP_ROUTES.INVOICES)} />
    </div>
  );
}
