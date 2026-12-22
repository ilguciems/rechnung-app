import { expect, type Page, test } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { signIn } from "./helpers/auth";
import { queryDb } from "./helpers/db";
import { createInvoice } from "./helpers/invoice";
import { createCompany } from "./helpers/org";
import { openInvoiceAction } from "./helpers/ui";
import { createVerifiedUser, type E2eUser } from "./helpers/users";

async function fillCustomer(page: Page, name: string) {
  await page.getByLabel("Kundenname / Firmenname").fill(name);
  await page.getByLabel("Strasse").fill("Kundenstraße");
  await page.getByLabel("Hausnummer").fill("9");
  await page.getByLabel("PLZ").fill("20095");
  await page.getByLabel("Ort").fill("Hamburg");
  await page.getByLabel("E-Mail (optional)").fill("kunde@example.com");
}

async function openInvoiceForm(
  page: Page,
  user: E2eUser,
  companyOverrides: Parameters<typeof createCompany>[1] = {},
) {
  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request, companyOverrides);

  await page.goto("/invoices/new");
  await expect(
    page.getByRole("heading", { name: "Neue Rechnung" }),
  ).toBeVisible();
}

test("a reverse charge invoice takes the buyer's VAT ID, no tax rate and stores the unit", async ({
  page,
}) => {
  await openInvoiceForm(page, {
    name: "E2E Reverse Charge",
    email: "invoice-reverse@e2e.test",
    password: "E2e-passwort-23",
  });

  await fillCustomer(page, "Bau GmbH");
  const reverseCharge = page.getByLabel(
    /Steuerschuldnerschaft des Leistungsempfängers/,
  );
  await reverseCharge.check();
  await expect(page.getByLabel("Steuersatz")).toHaveCount(0);
  await page
    .getByLabel("USt-IdNr. des Kunden", { exact: true })
    .fill("DE123456789");

  await page.getByLabel("Warenbeschreibung").fill("Bauleistung");
  await page.getByLabel("Menge").fill("2");
  await page.getByLabel("Einheit").selectOption("HUR");
  await page.getByLabel("Preis").fill("150");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/invoices$/);
  await expect(page.getByText(/Bau GmbH/)).toBeVisible();

  const [invoice] = await queryDb<{
    id: string;
    taxTreatment: string;
    customerVatId: string | null;
    customerIsBusiness: boolean;
  }>(
    'SELECT id, "taxTreatment", "customerVatId", "customerIsBusiness" FROM invoice WHERE "customerName" = $1',
    ["Bau GmbH"],
  );
  expect(invoice.taxTreatment).toBe("REVERSE_CHARGE");
  expect(invoice.customerVatId).toBe("DE123456789");
  expect(invoice.customerIsBusiness).toBe(true);

  const [item] = await queryDb<{
    quantity: number;
    unitCode: string;
    unitPrice: string;
  }>(
    'SELECT quantity, "unitCode", "unitPrice" FROM item WHERE "invoiceId" = $1',
    [invoice.id],
  );
  expect(item).toMatchObject({ quantity: 2, unitCode: "HUR" });
  expect(Number(item.unitPrice)).toBe(150);

  await openInvoiceAction(page, invoice.id, "Vorschau");
  const dialog = page.getByRole("dialog", { name: "Rechnungsvorschau" });
  await expect(dialog).toContainText(
    "Hinweis: Steuerschuldnerschaft des Leistungsempfängers gemäß § 13b UStG.",
  );
  await expect(dialog).toContainText(/300\.00\s*€/);
  await expect(dialog).toContainText("2 Std.");
  await expect(dialog).not.toContainText("Zwischensumme (Netto)");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator(`#${invoice.id}-action-button`)).toBeFocused();

  const xml = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/e-invoice`,
  );
  expect(xml.status()).toBe(200);
  const xmlBody = await xml.text();
  expect(xmlBody).toContain(">AE<");
  expect(xmlBody).toContain("DE123456789");
});

test("a company without VAT never divides the price and offers no tax rate", async ({
  page,
}) => {
  await openInvoiceForm(
    page,
    {
      name: "E2E Kleinunternehmer",
      email: "invoice-small@e2e.test",
      password: "E2e-passwort-24",
    },
    {
      isSubjectToVAT: false,
      firstTaxRate: null,
      secondTaxRate: null,
      eInvoiceEnabled: false,
    },
  );

  await expect(page.getByLabel("Steuersatz")).toHaveCount(0);
  await expect(
    page.getByLabel(/Steuerschuldnerschaft des Leistungsempfängers/),
  ).toHaveCount(0);

  await fillCustomer(page, "Privatkunde & Co");
  await page.getByLabel("Warenbeschreibung").fill("§19 Leistung");
  await page.getByLabel("Menge").fill("2");
  await page.getByLabel("Einheit").selectOption("LS");
  await page.getByLabel("Preis").fill("100");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/invoices$/);
  await expect(page.getByText(/Privatkunde & Co/)).toBeVisible();

  const [invoice] = await queryDb<{ id: string }>(
    'SELECT id FROM invoice WHERE "customerName" = $1',
    ["Privatkunde & Co"],
  );
  const [item] = await queryDb<{
    quantity: number;
    unitCode: string;
    unitPrice: string;
    taxRate: string | null;
  }>(
    'SELECT quantity, "unitCode", "unitPrice", "taxRate" FROM item WHERE "invoiceId" = $1',
    [invoice.id],
  );
  expect(item).toMatchObject({
    quantity: 2,
    unitCode: "LS",
    taxRate: null,
  });
  expect(Number(item.unitPrice)).toBe(100);

  await openInvoiceAction(page, invoice.id, "Vorschau");
  const dialog = page.getByRole("dialog", { name: "Rechnungsvorschau" });
  await expect(dialog).toContainText(
    "Hinweis: Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
  );
  await expect(dialog).toContainText(/200\.00\s*€/);
  await expect(dialog).toContainText("2 Psch.");
});

test("a private customer can be chosen in the form and stays a plain PDF", async ({
  page,
}) => {
  await openInvoiceForm(page, {
    name: "E2E Privat Formular",
    email: "invoice-b2c-form@e2e.test",
    password: "E2e-passwort-25",
  });

  const b2b = page.getByLabel("Geschäftskunde (B2B)");
  await expect(b2b).toBeChecked();
  await expect(
    page.getByLabel("Elektronische Adresse (optional)"),
  ).toBeVisible();

  await b2b.uncheck();
  await expect(page.getByLabel("Elektronische Adresse (optional)")).toHaveCount(
    0,
  );
  await expect(page.getByLabel("Adress-Schema")).toHaveCount(0);

  await fillCustomer(page, "Max Mustermann");
  await page.getByLabel("Warenbeschreibung").fill("Beratung");
  await page.getByLabel("Preis").fill("90");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/invoices$/);

  const [invoice] = await queryDb<{
    id: string;
    customerIsBusiness: boolean;
    customerVatId: string | null;
  }>(
    'SELECT id, "customerIsBusiness", "customerVatId" FROM invoice WHERE "customerName" = $1',
    ["Max Mustermann"],
  );
  expect(invoice.customerIsBusiness).toBe(false);
  expect(invoice.customerVatId).toBeNull();

  const xml = await page.request.get(
    `${E2E_BASE_URL}/api/invoices/${invoice.id}/e-invoice`,
  );
  expect(xml.status()).toBe(409);
  expect(((await xml.json()) as { code?: string }).code).toBe(
    "privateCustomer",
  );
});

test("a customer can be selected from the autocomplete with the keyboard", async ({
  page,
}) => {
  await openInvoiceForm(page, {
    name: "E2E Autocomplete",
    email: "invoice-autocomplete@e2e.test",
    password: "E2e-passwort-28",
  });
  await createInvoice(page.request, {
    customerName: "Tastatur Kunde GmbH",
    customerStreet: "Tastaturweg",
    customerHouseNumber: "7",
    customerZipCode: "12345",
    customerCity: "Berlin",
  });

  const input = page.getByLabel("Kundenname / Firmenname");
  await input.fill("Tastatur");
  await expect(
    page.getByRole("option", { name: /Tastatur Kunde GmbH/ }),
  ).toBeVisible();

  await page.keyboard.press("ArrowDown");
  await expect(input).toHaveAttribute(
    "aria-activedescendant",
    "customerName-option-0",
  );
  await page.keyboard.press("Enter");

  await expect(input).toHaveValue("Tastatur Kunde GmbH");
  await expect(page.getByLabel("Strasse")).toHaveValue("Tastaturweg");
  await expect(page.getByLabel("Hausnummer")).toHaveValue("7");
  await expect(page.getByLabel("PLZ")).toHaveValue("12345");
  await expect(page.getByLabel("Ort")).toHaveValue("Berlin");
});
