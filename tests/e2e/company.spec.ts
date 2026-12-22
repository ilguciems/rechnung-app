import { expect, test } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { queryDb } from "./helpers/db";
import { uploadLogo } from "./helpers/logo";
import { createCompany } from "./helpers/org";
import { createVerifiedUser, type E2eUser } from "./helpers/users";

test("company data opens read-only and asks to confirm recorded changes", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Firma Admin",
    email: "company-edit@e2e.test",
    password: "E2e-passwort-22",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);

  await page.goto("/company");
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Bearbeiten" })).toBeVisible();
  await expect(page.getByText("Kleingewerbe", { exact: true })).toBeVisible();
  await expect(page.getByText("Deutschland", { exact: true })).toBeVisible();
  await expect(page.getByText("Erika Mustermann")).toBeVisible();
  await expect(
    page.getByText("Umsatzsteuerpflichtig", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("19 %", { exact: true })).toBeVisible();
  await expect(page.getByText("Überwiegend Unternehmen (B2B)")).toBeVisible();
  await expect(page.getByText("DE89 **** **** 3000")).toBeVisible();

  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await expect(
    page.getByRole("heading", { name: "Firmendaten bearbeiten" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await page.getByLabel("Firmenname").fill("E2E Beispiel GmbH Neu");
  await page.getByRole("button", { name: "Speichern" }).click();

  const dialog = page.getByRole("dialog", { name: "Firmendaten speichern?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    "Änderungen gelten nur für neue Rechnungen",
  );
  await expect(dialog.getByText("Firmenname", { exact: true })).toBeVisible();
  await expect(dialog).toContainText("Vorher: E2E Beispiel GmbH");
  await expect(dialog).toContainText("Nachher: E2E Beispiel GmbH Neu");
  await expect(dialog).not.toContainText("Kundenkreis");

  const focusIsInDialog = () =>
    page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  await expect.poll(focusIsInDialog).toBe(true);
  for (let index = 0; index < 5; index++) {
    await page.keyboard.press("Tab");
    expect(await focusIsInDialog()).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Speichern" })).toBeFocused();
  await expect(page.getByLabel("Firmenname")).toHaveValue(
    "E2E Beispiel GmbH Neu",
  );

  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("Firmenname")).toHaveValue(
    "E2E Beispiel GmbH Neu",
  );
  const [unchanged] = await queryDb<{ name: string }>(
    "SELECT name FROM company WHERE name = $1",
    ["E2E Beispiel GmbH"],
  );
  expect(unchanged.name).toBe("E2E Beispiel GmbH");

  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Speichern" }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();
  await expect(page.getByText("E2E Beispiel GmbH Neu")).toBeVisible();

  const [saved] = await queryDb<{ name: string }>(
    "SELECT name FROM company WHERE name = $1",
    ["E2E Beispiel GmbH Neu"],
  );
  expect(saved.name).toBe("E2E Beispiel GmbH Neu");
});

test("a new logo shown in edit mode is the logo read mode shows after navigation", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Logo Edit",
    email: "company-logo-edit@e2e.test",
    password: "E2e-passwort-33",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);

  await page.goto("/company");
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await expect(
    page.getByRole("heading", { name: "Firmendaten bearbeiten" }),
  ).toBeVisible();

  const name = page.getByLabel("Firmenname");
  await name.fill("E2E Beispiel GmbH Geändert");
  await uploadLogo(page);
  await expect(name).toHaveValue("E2E Beispiel GmbH Geändert");

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/$/);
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

  const [company] = await queryDb<{ logoUrl: string | null }>(
    'SELECT "logoUrl" FROM company WHERE name = $1',
    ["E2E Beispiel GmbH"],
  );
  expect(company.logoUrl).toMatch(/^\/api\/assets\/logo_/);
});
