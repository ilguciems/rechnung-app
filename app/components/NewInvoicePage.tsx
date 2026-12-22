"use client";

import { useRouter } from "next/navigation";
import { APP_ROUTES } from "@/lib/app-routes";
import { InvoiceSection } from "./";

export default function NewInvoicePage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <InvoiceSection onCreated={() => router.push(APP_ROUTES.INVOICES)} />
    </div>
  );
}
