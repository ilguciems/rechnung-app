import { expect, test } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { createVerifiedUser, type E2eUser } from "./helpers/users";

test("a verified user without a company is kept on onboarding and can return from the profile", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Onboarding",
    email: "onboarding@e2e.test",
    password: "E2e-passwort-19",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);

  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(
    page.getByRole("heading", { name: "Firmendaten eingeben" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Firma einrichten" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Rechnungen" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  for (const path of ["/", "/invoices", "/invoices/new", "/company"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/onboarding$/);
  }

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile\//);
  await expect(
    page.getByText("Ihr Unternehmen ist noch nicht eingerichtet."),
  ).toBeVisible();

  await page
    .getByRole("main")
    .getByRole("link", { name: "Firma einrichten" })
    .click();
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("saving the company on onboarding opens the invoice workspace and the new routes", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Firma",
    email: "onboarding-form@e2e.test",
    password: "E2e-passwort-20",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByLabel("Firmenname").fill("Onboarding GmbH");
  await page.getByLabel("Straße").fill("Musterstraße");
  await page.getByLabel("Hausnummer").fill("7");
  await page.getByLabel("PLZ").fill("10115");
  await page.getByLabel("Ort").fill("Berlin");
  await page.getByLabel("Telefon").fill("+49301234567");
  await page.getByLabel("E-Mail", { exact: true }).fill("firma@example.com");
  await page.getByLabel("Bank", { exact: true }).fill("Commerzbank");
  await page.getByLabel("IBAN").fill("DE89370400440532013000");
  await page.getByLabel("BIC").fill("COBADEFFXXX");
  await page.getByLabel("Steuernummer").fill("12/345/67890");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/invoices\/new$/);
  await expect(
    page.getByRole("heading", { name: "Neue Rechnung" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Rechnungen", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Unternehmen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Firma einrichten" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Zurück zu Rechnungen" }).click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(
    page.getByRole("heading", { name: "Gespeicherte Rechnungen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Neue Rechnung" }),
  ).toHaveAttribute("href", "/invoices/new");

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.getByRole("link", { name: "Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);
  await expect(
    page.getByRole("heading", { name: "Unternehmensdaten" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Bearbeiten" })).toBeVisible();
});

test("a logo uploaded on onboarding stays visible on the company page", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Onboarding Logo",
    email: "onboarding-logo@e2e.test",
    password: "E2e-passwort-32",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.locator("#file").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(page.getByText("Logo hochgeladen!")).toBeVisible();

  await page.getByLabel("Firmenname").fill("Logo Onboarding GmbH");
  await page.getByLabel("Straße").fill("Musterstraße");
  await page.getByLabel("Hausnummer").fill("7");
  await page.getByLabel("PLZ").fill("10115");
  await page.getByLabel("Ort").fill("Berlin");
  await page.getByLabel("Telefon").fill("+49301234567");
  await page.getByLabel("E-Mail", { exact: true }).fill("firma@example.com");
  await page.getByLabel("Bank", { exact: true }).fill("Commerzbank");
  await page.getByLabel("IBAN").fill("DE89370400440532013000");
  await page.getByLabel("BIC").fill("COBADEFFXXX");
  await page.getByLabel("Steuernummer").fill("12/345/67890");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/invoices\/new$/);
  await page.getByRole("link", { name: "Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);

  const logo = page.getByAltText("Firmenlogo");
  await expect(logo).toBeVisible();
  await expect
    .poll(() =>
      logo.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
      ),
    )
    .toBe(true);
});
