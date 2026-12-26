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
  await expect(page).toHaveURL(/\/company\?edit=1$/);
  await expect(
    page.getByRole("heading", { name: "Firmendaten bearbeiten" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Mein Unternehmen ist umsatzsteuerpflichtig."),
  ).toBeChecked();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(page).toHaveURL(/\/company$/);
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

test("the logo changes from the read-only view on its route and stays after navigation", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Logo Dialog",
    email: "company-logo-dialog@e2e.test",
    password: "E2e-passwort-33",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request, { name: "E2E Logo Dialog GmbH" });

  await page.goto("/company");
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Logo hinzufügen" }).click();
  await expect(page).toHaveURL(/\/company\/logo$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmenslogo" }),
  ).toBeVisible();
  await uploadLogo(page);
  await expect(page).toHaveURL(/\/company$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();

  const [company] = await queryDb<{ logoUrl: string | null }>(
    'SELECT "logoUrl" FROM company WHERE name = $1',
    ["E2E Logo Dialog GmbH"],
  );
  expect(company.logoUrl).toMatch(/^\/api\/assets\/logo_/);

  const logo = page.getByAltText("Firmenlogo");
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.getAttribute("src"))
    .toContain(encodeURIComponent(company.logoUrl ?? ""));
  await expect
    .poll(() =>
      logo.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
      ),
    )
    .toBe(true);

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);
  await expect(page.getByRole("button", { name: "Logo ändern" })).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText("Firmenlogo")
        .evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
    )
    .toBe(true);
});

test("edit mode lives in the URL and warns before leaving unsaved changes", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Edit Guard",
    email: "company-edit-guard@e2e.test",
    password: "E2e-passwort-34",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request, { name: "E2E Edit Guard GmbH" });

  await page.goto("/company");
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await expect(page).toHaveURL(/\/company\?edit=1$/);

  await page.getByRole("link", { name: "Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Bearbeiten" }).click();
  const name = page.getByLabel("Firmenname");
  await name.fill("E2E Edit Guard GmbH Unfertig");

  await page.getByRole("link", { name: "Dashboard" }).click();
  const dialog = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  await expect(dialog).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const header = document.querySelector("header");
        if (!header) return false;
        const rect = header.getBoundingClientRect();
        const top = document.elementFromPoint(rect.left + 10, rect.top + 10);

        return !!top && !header.contains(top);
      }),
    )
    .toBe(true);
  await dialog.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/company\?edit=1$/);
  await expect(name).toHaveValue("E2E Edit Guard GmbH Unfertig");

  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(name).toHaveValue("E2E Edit Guard GmbH Unfertig");

  await page.getByRole("link", { name: "Unternehmen" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Verwerfen" }).click();

  await expect(page).toHaveURL(/\/company$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();
  await expect(page.getByText("E2E Edit Guard GmbH")).toBeVisible();

  const [company] = await queryDb<{ name: string }>(
    "SELECT name FROM company WHERE name = $1",
    ["E2E Edit Guard GmbH"],
  );
  expect(company.name).toBe("E2E Edit Guard GmbH");
});
