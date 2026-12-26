import { createHash } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { queryDb } from "./helpers/db";
import { prepareInvoice } from "./helpers/setup";
import { downloadInvoiceFile, openInvoiceAction } from "./helpers/ui";

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The original row without the two columns a storno is allowed to touch. */
async function originalSnapshot(invoiceId: string) {
  const [row] = await queryDb<{ doc: unknown }>(
    `SELECT to_jsonb(i) - 'status' - 'cancelledAt' AS doc FROM invoice i WHERE id = $1`,
    [invoiceId],
  );
  return row.doc;
}

async function postStorno(
  page: Page,
  invoiceId: string,
  itemId: string,
  quantity: number,
) {
  return page.request.post(`${E2E_BASE_URL}/api/invoices/${invoiceId}/storno`, {
    headers: { Origin: E2E_BASE_URL },
    data: { items: [{ itemId, quantity }] },
  });
}

test("a full storno from the list issues and archives a separate document, leaving the original untouched", async ({
  page,
}) => {
  const invoice = await prepareInvoice(page, {
    name: "E2E Storno",
    email: "storno@e2e.test",
    password: "E2e-passwort-16",
  });

  const originalPdf = await downloadInvoiceFile(
    page,
    invoice.id,
    "Rechnung als PDF",
  );
  const originalHash = sha256(originalPdf.bytes);
  const before = await originalSnapshot(invoice.id);

  const [originalItem] = await queryDb<{ id: string }>(
    'SELECT id FROM item WHERE "invoiceId" = $1',
    [invoice.id],
  );

  await openInvoiceAction(page, invoice.id, "Stornieren");

  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", {
      name: `Stornorechnung zu ${invoice.invoiceNumber} erstellen`,
    }),
  ).toBeVisible();
  await expect(
    dialog.getByLabel("Storno-Menge: Beratungsleistung"),
  ).toHaveValue("2");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator(`#${invoice.id}-action-button`)).toBeFocused();

  await openInvoiceAction(page, invoice.id, "Stornieren");
  await expect(
    dialog.getByLabel("Storno-Menge: Beratungsleistung"),
  ).toHaveValue("2");
  await dialog.getByLabel("Grund (optional)").fill("Kunde hat storniert");
  await dialog.getByRole("button", { name: "Stornieren" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Stornorechnung erstellt!")).toBeVisible();

  const [storno] = await queryDb<{
    id: string;
    invoiceNumber: string;
    status: string;
    documentType: string;
    stornoOfId: string;
    customerIsBusiness: boolean;
  }>(
    'SELECT id, "invoiceNumber", status, "documentType", "stornoOfId", "customerIsBusiness" FROM invoice WHERE "stornoOfId" = $1',
    [invoice.id],
  );
  expect(storno.invoiceNumber).toMatch(/^STO-\d{4}-0001$/);
  expect(storno.status).toBe("ISSUED");
  expect(storno.documentType).toBe("STORNO");
  expect(storno.stornoOfId).toBe(invoice.id);

  const stornoItems = await queryDb<{
    description: string;
    quantity: number;
    unitPrice: string;
    taxRate: string;
    sourceItemId: string;
  }>(
    'SELECT description, quantity, "unitPrice", "taxRate", "sourceItemId" FROM item WHERE "invoiceId" = $1',
    [storno.id],
  );
  expect(stornoItems).toHaveLength(1);
  expect(stornoItems[0]).toMatchObject({
    description: "Beratungsleistung",
    quantity: -2,
    sourceItemId: originalItem.id,
  });
  expect(Number(stornoItems[0].unitPrice)).toBe(100);
  expect(Number(stornoItems[0].taxRate)).toBe(19);

  const [original] = await queryDb<{
    status: string;
    cancelledAt: string | null;
  }>('SELECT status, "cancelledAt" FROM invoice WHERE id = $1', [invoice.id]);
  expect(original.status).toBe("CANCELLED");
  expect(original.cancelledAt).not.toBeNull();
  expect(await originalSnapshot(invoice.id)).toEqual(before);

  const again = await postStorno(page, invoice.id, originalItem.id, 1);
  expect(again.status()).toBe(409);
  expect(((await again.json()) as { error: string }).error).toBe(
    "Diese Rechnung wurde bereits storniert",
  );

  const edit = await page.request.put(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}`,
    { headers: { Origin: E2E_BASE_URL }, data: {} },
  );
  expect(edit.status()).toBe(409);
  expect(((await edit.json()) as { error: string }).error).toBe(
    "Diese Rechnung wurde bereits versendet",
  );

  await page.reload();
  await page.locator("#invoice-type-filter").selectOption("all");
  await expect(page.locator(`[id="${storno.id}-action-button"]`)).toBeVisible();

  const originalAgain = await downloadInvoiceFile(
    page,
    invoice.id,
    "Rechnung als PDF",
  );
  expect(sha256(originalAgain.bytes)).toBe(originalHash);

  const stornoPdf = await downloadInvoiceFile(
    page,
    storno.id,
    "Stornorechnung als PDF",
  );
  expect(stornoPdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const [stornoArchive] = await queryDb<{ sha256: string }>(
    'SELECT sha256 FROM document_archive WHERE "invoiceId" = $1 AND "documentType" = $2',
    [storno.id, "STORNO"],
  );
  expect(stornoArchive.sha256).toBe(sha256(stornoPdf.bytes));

  const xmlFile = await downloadInvoiceFile(
    page,
    storno.id,
    "Stornorechnung als E-Rechnung (XML)",
  );
  expect(xmlFile.name).toBe(`${storno.invoiceNumber}.xml`);
  const xml = xmlFile.bytes.toString("utf8");
  expect(xml).toContain(storno.invoiceNumber);
  expect(xml).toContain(invoice.invoiceNumber);
  expect(xml).toMatch(
    /<(?:ram:TypeCode|cbc:InvoiceTypeCode)>381<\/(?:ram:TypeCode|cbc:InvoiceTypeCode)>/,
  );

  const xmlApi = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${storno.id}/e-invoice`,
  );
  expect(xmlApi.status()).toBe(200);
  expect(xml).toBe(await xmlApi.text());
});

test("a partial storno keeps the invoice open and bounds the remaining quantity", async ({
  page,
}) => {
  const invoice = await prepareInvoice(
    page,
    {
      name: "E2E Teilstorno",
      email: "teil-storno@e2e.test",
      password: "E2e-passwort-17",
    },
    {},
    {
      items: [
        {
          description: "Beratungsleistung",
          quantity: 3,
          unitCode: "HUR",
          unitPrice: 100,
          taxRate: 19,
        },
      ],
    },
  );

  const [item] = await queryDb<{ id: string }>(
    'SELECT id FROM item WHERE "invoiceId" = $1',
    [invoice.id],
  );

  const first = await postStorno(page, invoice.id, item.id, 1);
  expect(first.status()).toBe(201);
  const firstStorno = (await first.json()) as { invoiceNumber: string };
  expect(firstStorno.invoiceNumber).toMatch(/^STO-\d{4}-0001$/);

  const [afterFirst] = await queryDb<{
    status: string;
    cancelledAt: string | null;
  }>('SELECT status, "cancelledAt" FROM invoice WHERE id = $1', [invoice.id]);
  expect(afterFirst).toEqual({ status: "OPEN", cancelledAt: null });

  const preview = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/storno`,
  );
  expect(preview.status()).toBe(200);
  expect(
    ((await preview.json()) as { items: { quantity: number }[] }).items[0]
      .quantity,
  ).toBe(2);

  const tooMany = await postStorno(page, invoice.id, item.id, 5);
  expect(tooMany.status()).toBe(409);
  expect(((await tooMany.json()) as { error: string }).error).toBe(
    "Die Storno-Menge übersteigt die noch offene Menge",
  );

  const edit = await page.request.put(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}`,
    { headers: { Origin: E2E_BASE_URL }, data: {} },
  );
  expect(edit.status()).toBe(409);
  expect(((await edit.json()) as { error: string }).error).toBe(
    "Diese Rechnung wurde storniert und kann nicht mehr bearbeitet werden",
  );

  const second = await postStorno(page, invoice.id, item.id, 2);
  expect(second.status()).toBe(201);
  const secondStorno = (await second.json()) as {
    id: string;
    invoiceNumber: string;
  };
  expect(secondStorno.invoiceNumber).toMatch(/^STO-\d{4}-0002$/);

  const [final] = await queryDb<{ status: string }>(
    "SELECT status FROM invoice WHERE id = $1",
    [invoice.id],
  );
  expect(final.status).toBe("CANCELLED");

  const stornoOfStorno = await postStorno(page, secondStorno.id, item.id, 1);
  expect(stornoOfStorno.status()).toBe(409);
  expect(((await stornoOfStorno.json()) as { error: string }).error).toBe(
    "Nur Rechnungen können storniert werden",
  );
});

test("a storno of a private customer stays a plain PDF", async ({ page }) => {
  const invoice = await prepareInvoice(
    page,
    {
      name: "E2E Storno B2C",
      email: "storno-b2c@e2e.test",
      password: "E2e-passwort-18",
    },
    {},
    {
      customerIsBusiness: false,
      customerEmail: "privat@example.com",
      items: [
        {
          description: "Beratungsleistung",
          quantity: 1,
          unitCode: "HUR",
          unitPrice: 50,
          taxRate: 19,
        },
      ],
    },
  );

  const [item] = await queryDb<{ id: string }>(
    'SELECT id FROM item WHERE "invoiceId" = $1',
    [invoice.id],
  );

  const response = await postStorno(page, invoice.id, item.id, 1);
  expect(response.status()).toBe(201);

  const [storno] = await queryDb<{
    id: string;
    customerIsBusiness: boolean;
  }>('SELECT id, "customerIsBusiness" FROM invoice WHERE "stornoOfId" = $1', [
    invoice.id,
  ]);
  expect(storno.customerIsBusiness).toBe(false);

  await page.reload();
  await page.locator("#invoice-type-filter").selectOption("all");
  await expect(page.locator(`[id="${storno.id}-action-button"]`)).toBeVisible();
  const pdf = await downloadInvoiceFile(
    page,
    storno.id,
    "Stornorechnung als PDF",
  );
  expect(pdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");

  const [archive] = await queryDb<{ sha256: string }>(
    'SELECT sha256 FROM document_archive WHERE "invoiceId" = $1 AND "documentType" = $2',
    [storno.id, "STORNO"],
  );
  expect(archive.sha256).toBe(sha256(pdf.bytes));

  const xml = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${storno.id}/e-invoice`,
  );
  expect(xml.status()).toBe(409);
  expect(((await xml.json()) as { code?: string }).code).toBe(
    "privateCustomer",
  );
});
