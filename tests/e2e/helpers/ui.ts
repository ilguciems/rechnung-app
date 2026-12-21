import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

function invoiceRow(page: Page, invoiceId: string) {
  return page.locator(`li:has([id="${invoiceId}-action-button"])`);
}

export async function openInvoiceAction(
  page: Page,
  invoiceId: string,
  actionName: string,
) {
  await invoiceRow(page, invoiceId)
    .getByRole("button", { name: "Aktionen" })
    .click();
  await page.getByRole("menuitem", { name: actionName }).click();
}

export async function downloadInvoiceFile(
  page: Page,
  invoiceId: string,
  actionName: string,
) {
  await invoiceRow(page, invoiceId)
    .getByRole("button", { name: "Aktionen" })
    .click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: actionName }).click(),
  ]);
  const filePath = await download.path();
  if (!filePath) throw new Error(`download "${actionName}" has no file`);

  return {
    bytes: await readFile(filePath),
    name: download.suggestedFilename(),
  };
}
