import { expect, test } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { queryDb } from "./helpers/db";
import { createCompany } from "./helpers/org";
import { createVerifiedUser, type E2eUser } from "./helpers/users";

const user: E2eUser = {
  name: "E2E Templates",
  email: "email-templates@e2e.test",
  password: "E2e-passwort-31",
};

test("an organization admin can create, edit and delete a custom email template", async ({
  page,
}) => {
  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
  await createCompany(page.request, { eInvoiceEnabled: false });

  const [org] = await queryDb<{ id: string }>(
    `SELECT o.id
       FROM organization o
       JOIN organization_member m ON m."organizationId" = o.id
       JOIN "user" u ON u.id = m."userId"
      WHERE u.email = $1`,
    [user.email],
  );

  await page.goto(`/organization/${org.id}/admin?tab=templates`);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "E-Mail-Vorlagen" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Neue Vorlage" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("E2E Mahnung");
  await dialog.getByLabel("Verwendung").selectOption("REMINDER_2");
  await dialog.getByLabel("Betreff").fill("Mahnung {{invoiceNumber}}");
  await dialog.getByRole("tab", { name: "HTML" }).click();
  await dialog
    .getByLabel("HTML-Quelltext")
    .fill("<p>Hallo {{customerName}}</p>");
  await dialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText("E2E Mahnung")).toBeVisible();

  const created = await queryDb<{
    kind: string;
    subject: string;
    bodyHtml: string;
  }>(
    'SELECT kind, subject, "bodyHtml" FROM email_template WHERE "organizationId" = $1 AND name = $2',
    [org.id, "E2E Mahnung"],
  );
  expect(created).toEqual([
    {
      kind: "REMINDER_2",
      subject: "Mahnung {{invoiceNumber}}",
      bodyHtml: "<p>Hallo {{customerName}}</p>",
    },
  ]);

  await page.getByRole("button", { name: "Bearbeiten: E2E Mahnung" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("E2E Mahnung 2");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText("E2E Mahnung 2")).toBeVisible();

  await page.getByRole("button", { name: "Löschen: E2E Mahnung 2" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Löschen" })
    .click();
  await expect(page.getByText("E2E Mahnung 2")).toHaveCount(0);
});
