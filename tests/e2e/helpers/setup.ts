import { expect, type Page } from "@playwright/test";
import { signIn } from "./auth";
import {
  type BUSINESS_INVOICE,
  createInvoice,
  type E2eInvoice,
} from "./invoice";
import { type COMPANY_PAYLOAD, createCompany } from "./org";
import { createVerifiedUser, type E2eUser } from "./users";

/**
 * Signs a fresh user in, creates their company and one invoice through the
 * API, then opens the list that shows it.
 */
export async function prepareInvoice(
  page: Page,
  user: E2eUser,
  companyOverrides: Partial<typeof COMPANY_PAYLOAD> = {},
  invoiceOverrides: Partial<typeof BUSINESS_INVOICE> = {},
): Promise<E2eInvoice> {
  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);

  await createCompany(page.request, companyOverrides);
  const invoice = await createInvoice(page.request, invoiceOverrides);

  await page.goto("/invoices");
  await expect(
    page.getByRole("heading", { name: "Gespeicherte Rechnungen" }),
  ).toBeVisible();
  await expect(page.getByText(invoice.invoiceNumber)).toBeVisible();

  return invoice;
}
