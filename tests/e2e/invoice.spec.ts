import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { queryDb } from "./helpers/db";
import { prepareInvoice } from "./helpers/setup";
import { downloadInvoiceFile } from "./helpers/ui";

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

test("the first PDF download archives the document and later downloads serve the same bytes", async ({
  page,
}) => {
  const invoice = await prepareInvoice(
    page,
    {
      name: "E2E Rechnungssteller",
      email: "rechnungssteller@e2e.test",
      password: "E2e-passwort-13",
    },
    { eInvoiceEnabled: false },
  );

  const first = await downloadInvoiceFile(page, invoice.id, "Rechnung als PDF");
  expect(first.name).toBe(`invoice-${invoice.id}.pdf`);
  expect(first.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");

  const [archive] = await queryDb<{ sha256: string; size: number }>(
    'SELECT sha256, octet_length(bytes) AS size FROM document_archive WHERE "invoiceId" = $1 AND "documentType" = $2',
    [invoice.id, "INVOICE"],
  );
  expect(archive.sha256).toBe(sha256(first.bytes));
  expect(Number(archive.size)).toBe(first.bytes.length);

  const [dispatched] = await queryDb<{
    dispatchedAt: string | null;
    dispatchChannel: string | null;
  }>('SELECT "dispatchedAt", "dispatchChannel" FROM invoice WHERE id = $1', [
    invoice.id,
  ]);
  expect(dispatched.dispatchedAt).not.toBeNull();
  expect(dispatched.dispatchChannel).toBe("POST");

  const second = await downloadInvoiceFile(
    page,
    invoice.id,
    "Rechnung als PDF",
  );
  expect(sha256(second.bytes)).toBe(archive.sha256);

  const archiveRows = await queryDb<{ count: string }>(
    'SELECT count(*)::text AS count FROM document_archive WHERE "invoiceId" = $1',
    [invoice.id],
  );
  expect(archiveRows[0].count).toBe("1");

  const xml = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/e-invoice`,
  );
  expect(xml.status()).toBe(409);
});

test("a business invoice keeps its XRechnung XML inside the archived hybrid file", async ({
  page,
}) => {
  const invoice = await prepareInvoice(page, {
    name: "E2E E-Rechnung",
    email: "erechnung@e2e.test",
    password: "E2e-passwort-14",
  });

  const pdf = await downloadInvoiceFile(page, invoice.id, "Rechnung als PDF");

  const [archive] = await queryDb<{ sha256: string }>(
    'SELECT sha256 FROM document_archive WHERE "invoiceId" = $1 AND "documentType" = $2',
    [invoice.id, "INVOICE"],
  );
  expect(archive.sha256).toBe(sha256(pdf.bytes));

  const xmlFile = await downloadInvoiceFile(
    page,
    invoice.id,
    "E-Rechnung (XML)",
  );
  expect(xmlFile.name).toBe(`${invoice.invoiceNumber}.xml`);
  const xml = xmlFile.bytes.toString("utf8");

  const response = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/e-invoice`,
  );
  expect(response.status()).toBe(200);
  expect(xml).toBe(await response.text());
  expect(xml).toContain(invoice.invoiceNumber);

  const [log] = await queryDb<{ source: string }>(
    `SELECT metadata->>'source' AS source FROM activity_log
     WHERE "entityId" = $1 AND action = 'DOWNLOAD' AND metadata->>'format' = 'xml'
     ORDER BY "createdAt" DESC LIMIT 1`,
    [invoice.id],
  );
  expect(log.source).toBe("archive");
});

test("a private customer never gets an e-invoice", async ({ page }) => {
  const invoice = await prepareInvoice(
    page,
    {
      name: "E2E Privatkunde",
      email: "privatkunde@e2e.test",
      password: "E2e-passwort-15",
    },
    {},
    { customerIsBusiness: false, customerEmail: "privat@example.com" },
  );

  const pdf = await downloadInvoiceFile(page, invoice.id, "Rechnung als PDF");
  expect(pdf.bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");

  const [archive] = await queryDb<{ sha256: string }>(
    'SELECT sha256 FROM document_archive WHERE "invoiceId" = $1 AND "documentType" = $2',
    [invoice.id, "INVOICE"],
  );
  expect(archive.sha256).toBe(sha256(pdf.bytes));

  const response = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/e-invoice`,
  );
  expect(response.status()).toBe(409);
  const body = (await response.json()) as { code?: string; error?: string };
  expect(body.code).toBe("privateCustomer");
  expect(body.error).toBe(
    "Für Privatkunden werden keine E-Rechnungen ausgestellt",
  );
});
