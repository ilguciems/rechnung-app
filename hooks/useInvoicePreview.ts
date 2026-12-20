"use client";

import { useQuery } from "@tanstack/react-query";
import { ROUTES } from "@/lib/api-routes";

export type InvoicePreviewItem = {
  id: string;
  description: string;
  quantity: number;
  unitCode: string | null;
  unitPrice: number;
  taxRate: number | null;
};

export type InvoicePreviewCompany = {
  name: string;
  street: string;
  houseNumber: string;
  addressSupplement: string | null;
  zipCode: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  iban: string;
  bic: string;
  bank: string;
  logoUrl: string | null;
  isSubjectToVAT: boolean;
  legalForm: string;
  steuernummer: string | null;
  ustId: string | null;
  handelsregisternummer: string | null;
};

export type InvoicePreviewData = {
  id: string;
  invoiceNumber: string;
  customerNumber: string | null;
  customerName: string;
  customerStreet: string;
  customerHouseNumber: string;
  customerAddressSupplement: string | null;
  customerZipCode: string;
  customerCity: string;
  customerCountry: string;
  customerEmail: string | null;
  customerPhone: string | null;
  customerIsBusiness: boolean;
  customerElectronicAddress: string | null;
  customerElectronicAddressScheme: string | null;
  sellerIdentifier: string | null;
  /** §13b UStG treatment frozen with the document. */
  taxTreatment?: "STANDARD" | "REVERSE_CHARGE";
  customerVatId?: string | null;
  buyerReference: string | null;
  createdAt: string;
  /** BT-72 from the form; null means "the invoice date". */
  serviceDate: string | null;
  status: "OPEN" | "PAID" | "ISSUED" | "CANCELLED";
  documentType: "INVOICE" | "STORNO";
  deliveryMethod: "EMAIL" | "POST";
  paidAtIssue: boolean;
  paymentMethod: string | null;
  stornoOf: { invoiceNumber: string; createdAt: string } | null;
  items: InvoicePreviewItem[];
  companySnapshot: InvoicePreviewCompany | null;
};

export function useInvoicePreview(id: string | null) {
  return useQuery<InvoicePreviewData, Error>({
    queryKey: ["invoice-preview", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await fetch(ROUTES.INVOICE(id as string));

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Laden");
      }

      return res.json();
    },
    staleTime: 1000 * 30,
  });
}
