import type { APIRequestContext } from "@playwright/test";
import { E2E_BASE_URL } from "../env";
import { waitForEmail } from "./outbox";

export const COMPANY_PAYLOAD = {
  name: "E2E Beispiel GmbH",
  legalForm: "KLEINGEWERBE",
  street: "Beispielstraße",
  houseNumber: "12",
  zipCode: "10115",
  city: "Berlin",
  country: "DE",
  phone: "+49301234567",
  email: "firma@example.com",
  contactPoint: "Erika Mustermann",
  bank: "Commerzbank",
  iban: "DE89370400440532013000",
  bic: "COBADEFFXXX",
  steuernummer: "12/345/67890",
  isSubjectToVAT: true,
  firstTaxRate: 19,
  secondTaxRate: 7,
  eInvoiceEnabled: true,
  eInvoiceFormat: "HYBRID",
  defaultCustomerIsBusiness: true,
};

async function postJson(
  request: APIRequestContext,
  path: string,
  data: unknown,
) {
  const res = await request.post(`${E2E_BASE_URL}${path}`, {
    headers: { Origin: E2E_BASE_URL },
    data,
  });

  if (!res.ok()) {
    throw new Error(`POST ${path} failed: ${res.status()} ${await res.text()}`);
  }

  return res.json();
}

export type CompanyOverrides = Partial<
  Omit<typeof COMPANY_PAYLOAD, "firstTaxRate" | "secondTaxRate">
> & {
  firstTaxRate?: number | null;
  secondTaxRate?: number | null;
};

export function createCompany(
  request: APIRequestContext,
  overrides: CompanyOverrides = {},
) {
  return postJson(request, "/api/company", {
    ...COMPANY_PAYLOAD,
    ...overrides,
  });
}

export async function inviteToOrganization(
  request: APIRequestContext,
  email: string,
  role: "member" | "admin" = "member",
) {
  await postJson(request, "/api/organization/invite", { email, role });

  const mail = await waitForEmail(email, "bei Rechnung App bei.");
  const link = mail.text.match(/https?:\/\/\S+/)?.[0];

  if (!link) {
    throw new Error(`No invite link in email to ${email}`);
  }

  const token = new URL(link).searchParams.get("token");

  if (!token) {
    throw new Error(`No token in invite link ${link}`);
  }

  return { link, token };
}
