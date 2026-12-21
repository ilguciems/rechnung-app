import type { APIRequestContext } from "@playwright/test";
import { E2E_BASE_URL } from "../env";

export type E2eInvoice = {
  id: string;
  invoiceNumber: string;
  customerName: string;
};

export const BUSINESS_INVOICE = {
  customerName: "Kunde Beispiel GmbH",
  customerStreet: "Kundenweg",
  customerHouseNumber: "5",
  customerZipCode: "20095",
  customerCity: "Hamburg",
  customerCountry: "DE",
  customerEmail: "kunde@example.com",
  customerIsBusiness: true,
  items: [
    {
      description: "Beratungsleistung",
      quantity: 2,
      unitCode: "HUR",
      unitPrice: 100,
      taxRate: 19,
    },
  ],
};

export async function createInvoice(
  request: APIRequestContext,
  overrides: Partial<typeof BUSINESS_INVOICE> = {},
): Promise<E2eInvoice> {
  const res = await request.post(`${E2E_BASE_URL}/api/invoices`, {
    headers: { Origin: E2E_BASE_URL },
    data: { ...BUSINESS_INVOICE, ...overrides },
  });

  if (!res.ok()) {
    throw new Error(
      `POST /api/invoices failed: ${res.status()} ${await res.text()}`,
    );
  }

  return res.json();
}
