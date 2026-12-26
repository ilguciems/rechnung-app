import { expect, test } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { signIn } from "./helpers/auth";
import { queryDb } from "./helpers/db";
import { linkFromEmail, waitForEmail } from "./helpers/outbox";

const SUPERADMIN = {
  name: "E2E Admin",
  email: "superadmin@e2e.test",
  password: "E2e-passwort-1",
};
const SECOND_ADMIN = {
  name: "E2E Second Admin",
  email: "second-admin@e2e.test",
  password: "E2e-passwort-3",
};
const NEW_PASSWORD = "E2e-passwort-2";

// The suite shares one database; later tests rely on the first user existing.
test.describe.configure({ mode: "serial" });

test("the first registered user is verified and becomes the superadmin", async ({
  page,
}) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(SUPERADMIN.name);
  await page.getByLabel("Email").fill(SUPERADMIN.email);
  await page.getByLabel("Passwort", { exact: true }).fill(SUPERADMIN.password);
  await page.getByLabel("Passwort bestätigen").fill(SUPERADMIN.password);
  await page.getByRole("button", { name: "Erstellen" }).click();

  await expect(page).toHaveURL(
    `/verify-email?email=${encodeURIComponent(SUPERADMIN.email)}`,
  );
  await expect(
    page.getByRole("heading", { name: "E-Mail-Bestätigung erforderlich." }),
  ).toBeVisible();

  const [created] = await queryDb<{ role: string; emailVerified: boolean }>(
    'SELECT role, "emailVerified" FROM "user" WHERE email = $1',
    [SUPERADMIN.email],
  );
  expect(created).toEqual({ role: "superadmin", emailVerified: false });

  const mail = await waitForEmail(
    SUPERADMIN.email,
    "Bestätigen Sie Ihre E-Mail-Adresse",
  );
  await page.goto(linkFromEmail(mail));
  await expect(page).toHaveURL(/\/sign-in/);

  const [verified] = await queryDb<{ emailVerified: boolean }>(
    'SELECT "emailVerified" FROM "user" WHERE email = $1',
    [SUPERADMIN.email],
  );
  expect(verified.emailVerified).toBe(true);

  await signIn(page, SUPERADMIN.email, SUPERADMIN.password);

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("tab", { name: "Benutzer" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Administration" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Firma einrichten" }),
  ).toHaveCount(0);
});

test("an expired timer cookie redirects to sign-in and clears the cookie", async ({
  page,
  context,
}) => {
  await context.addCookies([
    {
      name: "timer-expires-at",
      value: String(Date.now() - 60_000),
      url: E2E_BASE_URL,
    },
  ]);

  await page.goto("/");

  await expect(page).toHaveURL(/\/sign-in\?reason=session_expired/);
  await expect(
    page.getByText(
      "Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.",
    ),
  ).toBeVisible();

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name === "timer-expires-at")).toBe(
    false,
  );
});

test("another admin cannot modify or delete the superadmin", async ({
  page,
}) => {
  await signIn(page, SUPERADMIN.email, SUPERADMIN.password);
  await expect(page).toHaveURL(/\/admin$/);

  const [superadmin] = await queryDb<{ id: string }>(
    'SELECT id FROM "user" WHERE email = $1',
    [SUPERADMIN.email],
  );

  const created = await page.request.post("/api/auth/admin/create-user", {
    headers: { Origin: E2E_BASE_URL },
    data: {
      ...SECOND_ADMIN,
      role: "admin",
      data: { emailVerified: true },
    },
  });
  expect(created.status()).toBe(200);

  const signOut = await page.request.post("/api/auth/sign-out", {
    headers: { Origin: E2E_BASE_URL },
  });
  expect(signOut.status()).toBe(200);

  await signIn(page, SECOND_ADMIN.email, SECOND_ADMIN.password);
  await expect(page).toHaveURL(/\/admin$/);

  const update = await page.request.post("/api/auth/admin/update-user", {
    headers: { Origin: E2E_BASE_URL },
    data: { userId: superadmin.id, data: { name: "Hijacked" } },
  });
  expect(update.status()).toBe(403);
  expect(await update.text()).toContain(
    "This protected account cannot be modified.",
  );

  const remove = await page.request.post("/api/auth/admin/remove-user", {
    headers: { Origin: E2E_BASE_URL },
    data: { userId: superadmin.id },
  });
  expect(remove.status()).toBe(403);
  expect(await remove.text()).toContain(
    "This protected account cannot be deleted.",
  );

  const [after] = await queryDb<{ name: string; role: string }>(
    'SELECT name, role FROM "user" WHERE id = $1',
    [superadmin.id],
  );
  expect(after).toEqual({ name: SUPERADMIN.name, role: "superadmin" });
});

test("a forgotten password can be reset through the emailed link", async ({
  page,
}) => {
  await page.goto("/forgot-password");
  await page.getByLabel("E-Mail").fill(SUPERADMIN.email);
  await page.getByRole("button", { name: "Passwort zurücksetzen" }).click();

  await expect(page).toHaveURL(
    `/forgot-password-email-sent?email=${encodeURIComponent(SUPERADMIN.email)}`,
  );

  const mail = await waitForEmail(
    SUPERADMIN.email,
    "Setzen Sie Ihr Passwort zurück",
  );
  await page.goto(linkFromEmail(mail));

  await expect(page).toHaveURL(/\/reset-password\?token=/);
  await expect(
    page.getByRole("heading", { name: "Passwort zurücksetzen" }),
  ).toBeVisible();

  await page.getByLabel("Passwort", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Passwort bestätigen").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Passwort zurücksetzen" }).click();

  await expect(page).toHaveURL(/\/sign-in$/);

  await signIn(page, SUPERADMIN.email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
});
