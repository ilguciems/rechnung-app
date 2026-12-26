import { type Browser, expect, type Page, test } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { signIn } from "./helpers/auth";
import { queryDb } from "./helpers/db";
import { createCompany, inviteToOrganization } from "./helpers/org";
import { linkFromEmail, waitForEmail } from "./helpers/outbox";
import { createVerifiedUser, type E2eUser, signUpApi } from "./helpers/users";

async function membershipRole(email: string) {
  const [row] = await queryDb<{ role: string }>(
    'SELECT m.role FROM organization_member m JOIN "user" u ON u.id = m."userId" WHERE u.email = $1',
    [email],
  );
  return row?.role;
}

async function newInviteePage(browser: Browser) {
  const context = await browser.newContext({
    baseURL: E2E_BASE_URL,
    locale: "de-DE",
  });
  return { context, page: await context.newPage() };
}

async function signInWithInviteToken(page: Page, user: E2eUser) {
  await page.getByLabel("Passwort", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Einloggen" }).click();
  await expect(
    page.getByRole("heading", { name: "Einladung zur Organisation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Beitreten" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("an admin created on the admin page activates the account through the welcome link", async ({
  page,
  browser,
}) => {
  const inviter: E2eUser = {
    name: "E2E Inviter",
    email: "inviter@e2e.test",
    password: "E2e-passwort-4",
  };
  await createVerifiedUser(inviter, { globalRole: "admin" });
  await signIn(page, inviter.email, inviter.password);
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("tab", { name: "Admin erstellen" }).click();
  await page.getByLabel("Vollständiger Name").fill("Eingeladener Admin");
  await page.getByLabel("E-Mail-Adresse").fill("neuer-admin@e2e.test");
  await page.getByRole("button", { name: "Admin einladen" }).click();

  const mail = await waitForEmail(
    "neuer-admin@e2e.test",
    "Willkommen! Aktivieren Sie Ihr Admin-Konto",
  );

  const { context, page: inviteePage } = await newInviteePage(browser);
  try {
    await inviteePage.goto(linkFromEmail(mail));
    await expect(inviteePage).toHaveURL(/\/reset-password\?/);
    await expect(inviteePage).toHaveURL(/welcome=true/);
    await expect(
      inviteePage.getByRole("heading", { name: "Konto aktivieren" }),
    ).toBeVisible();

    await inviteePage
      .getByLabel("Passwort", { exact: true })
      .fill("E2e-passwort-5");
    await inviteePage.getByLabel("Passwort bestätigen").fill("E2e-passwort-5");
    await inviteePage
      .getByRole("button", { name: "Passwort festlegen" })
      .click();
    await expect(inviteePage).toHaveURL(/\/sign-in$/);

    await signIn(inviteePage, "neuer-admin@e2e.test", "E2e-passwort-5");
    await expect(inviteePage).toHaveURL(/\/admin$/);
  } finally {
    await context.close();
  }

  const [created] = await queryDb<{ role: string; emailVerified: boolean }>(
    'SELECT role, "emailVerified" FROM "user" WHERE email = $1',
    ["neuer-admin@e2e.test"],
  );
  expect(created).toEqual({ role: "admin", emailVerified: true });
});

test("an invited member joins through the sign-up link", async ({
  page,
  browser,
}) => {
  const orgAdmin: E2eUser = {
    name: "E2E Org Admin",
    email: "org-admin@e2e.test",
    password: "E2e-passwort-6",
  };
  const invitee: E2eUser = {
    name: "E2E Mitglied",
    email: "mitglied@e2e.test",
    password: "E2e-passwort-7",
  };

  await createVerifiedUser(orgAdmin);
  await signIn(page, orgAdmin.email, orgAdmin.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);
  const { link: inviteLink, token } = await inviteToOrganization(
    page.request,
    invitee.email,
  );

  const { context, page: inviteePage } = await newInviteePage(browser);
  try {
    await inviteePage.goto(inviteLink);
    await expect(inviteePage).toHaveURL(/\/sign-up\?token=/);
    await expect(inviteePage).toHaveURL(new RegExp(`token=${token}`));

    await inviteePage.getByLabel("Name").fill(invitee.name);
    await inviteePage
      .getByLabel("Passwort", { exact: true })
      .fill(invitee.password);
    await inviteePage.getByLabel("Passwort bestätigen").fill(invitee.password);
    await inviteePage.getByRole("button", { name: "Erstellen" }).click();

    await expect(inviteePage).toHaveURL(
      `/verify-email?email=${encodeURIComponent(invitee.email)}`,
    );

    const verifyMail = await waitForEmail(
      invitee.email,
      "Bestätigen Sie Ihre E-Mail-Adresse",
    );
    await inviteePage.goto(linkFromEmail(verifyMail));

    await expect(inviteePage).toHaveURL(/\/sign-in\?token=/);
    await expect(inviteePage).toHaveURL(new RegExp(`token=${token}`));

    await signInWithInviteToken(inviteePage, invitee);
  } finally {
    await context.close();
  }

  expect(await membershipRole(invitee.email)).toBe("member");
});

test("forgot-password with an invitation token returns to the invitation", async ({
  page,
  browser,
}) => {
  const orgAdmin: E2eUser = {
    name: "E2E Org Admin 2",
    email: "org-admin-2@e2e.test",
    password: "E2e-passwort-8",
  };
  const invitee: E2eUser = {
    name: "E2E Reset Invitee",
    email: "reset-invitee@e2e.test",
    password: "E2e-passwort-9",
  };
  const newPassword = "E2e-passwort-10";
  await createVerifiedUser(orgAdmin);
  await createVerifiedUser(invitee);
  await signIn(page, orgAdmin.email, orgAdmin.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);
  const { link: inviteLink, token } = await inviteToOrganization(
    page.request,
    invitee.email,
  );

  const { context, page: inviteePage } = await newInviteePage(browser);
  try {
    await inviteePage.goto(inviteLink);
    await expect(inviteePage).toHaveURL(/\/sign-in\?token=/);
    await expect(inviteePage).toHaveURL(new RegExp(`token=${token}`));

    await inviteePage
      .getByRole("link", { name: "Ich habe mein Passwort vergessen" })
      .click();
    await expect(inviteePage).toHaveURL(`/forgot-password?token=${token}`);

    await inviteePage.getByLabel("E-Mail").fill(invitee.email);
    await inviteePage
      .getByRole("button", { name: "Passwort zurücksetzen" })
      .click();
    await expect(inviteePage).toHaveURL(
      `/forgot-password-email-sent?email=${encodeURIComponent(invitee.email)}`,
    );

    const resetMail = await waitForEmail(
      invitee.email,
      "Setzen Sie Ihr Passwort zurück",
    );
    await inviteePage.goto(linkFromEmail(resetMail));

    await expect(inviteePage).toHaveURL(/\/reset-password\?/);
    await expect(inviteePage).toHaveURL(new RegExp(`inviteToken=${token}`));
    await expect(
      inviteePage.getByRole("heading", { name: "Passwort zurücksetzen" }),
    ).toBeVisible();

    await inviteePage.getByLabel("Passwort", { exact: true }).fill(newPassword);
    await inviteePage.getByLabel("Passwort bestätigen").fill(newPassword);
    await inviteePage
      .getByRole("button", { name: "Passwort zurücksetzen" })
      .click();

    await expect(inviteePage).toHaveURL(
      new RegExp(`/sign-in\\?token=${token}`),
    );

    await inviteePage.getByLabel("Passwort", { exact: true }).fill(newPassword);
    await inviteePage.getByRole("button", { name: "Einloggen" }).click();
    await expect(
      inviteePage.getByRole("heading", { name: "Einladung zur Organisation" }),
    ).toBeVisible();
    await inviteePage.getByRole("button", { name: "Beitreten" }).click();
    await expect(inviteePage).toHaveURL(/\/$/);
  } finally {
    await context.close();
  }

  expect(await membershipRole(invitee.email)).toBe("member");
});

test("resending the verification email from an invitation keeps the invitation token", async ({
  page,
  browser,
}) => {
  const orgAdmin: E2eUser = {
    name: "E2E Org Admin 3",
    email: "org-admin-3@e2e.test",
    password: "E2e-passwort-11",
  };
  const invitee: E2eUser = {
    name: "E2E Unverified",
    email: "unverified-invitee@e2e.test",
    password: "E2e-passwort-12",
  };

  await createVerifiedUser(orgAdmin);
  await signUpApi(invitee);
  await signIn(page, orgAdmin.email, orgAdmin.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);
  const { link: inviteLink, token } = await inviteToOrganization(
    page.request,
    invitee.email,
  );

  const { context, page: inviteePage } = await newInviteePage(browser);
  try {
    await inviteePage.goto(inviteLink);
    await expect(inviteePage).toHaveURL(/\/sign-in\?token=/);

    await inviteePage
      .getByLabel("Passwort", { exact: true })
      .fill(invitee.password);
    await inviteePage.getByRole("button", { name: "Einloggen" }).click();

    await expect(inviteePage).toHaveURL(/\/refresh-email-verification\?/);
    await expect(inviteePage).toHaveURL(new RegExp(`token=${token}`));
    await expect(
      inviteePage.getByRole("heading", {
        name: "Bestätigungslink erneut senden",
      }),
    ).toBeVisible();

    await inviteePage
      .getByRole("button", { name: "Bestätigungslink erneut senden" })
      .click();

    const verifyMail = await waitForEmail(
      invitee.email,
      "Bestätigen Sie Ihre E-Mail-Adresse",
      (mail) => mail.text.includes(token),
    );
    const verifyLink = linkFromEmail(verifyMail);
    expect(decodeURIComponent(verifyLink)).toContain(
      `/organization/invite?token=${token}`,
    );

    await inviteePage.goto(verifyLink);
    await expect(inviteePage).toHaveURL(/\/sign-in\?token=/);
    await expect(inviteePage).toHaveURL(new RegExp(`token=${token}`));

    await signInWithInviteToken(inviteePage, invitee);
  } finally {
    await context.close();
  }

  expect(await membershipRole(invitee.email)).toBe("member");
});
