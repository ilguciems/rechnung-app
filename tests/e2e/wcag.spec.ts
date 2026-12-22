import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { createInvoice } from "./helpers/invoice";
import { createCompany } from "./helpers/org";
import { createVerifiedUser, type E2eUser } from "./helpers/users";

const WCAG_21_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

type Violation = {
  id: string;
  impact?: string | null;
  help: string;
  nodes: { html: string; target: unknown[] }[];
};

function describeViolations(violations: Violation[]) {
  return violations
    .map(
      (violation) =>
        `${violation.id} (${violation.impact ?? "unknown"}): ${violation.help}\n` +
        violation.nodes
          .map((node) => `  ${node.target.join(" ")}\n  ${node.html}`)
          .join("\n"),
    )
    .join("\n\n");
}

async function scanPage(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG_21_AA)
    .analyze();

  return { label, violations };
}

function expectNoViolations(results: Awaited<ReturnType<typeof scanPage>>[]) {
  const offending = results.filter((result) => result.violations.length > 0);

  expect(
    offending,
    offending
      .map(
        (result) => `${result.label}\n${describeViolations(result.violations)}`,
      )
      .join("\n\n"),
  ).toEqual([]);
}

test("the sign-in page has no WCAG 2.1 AA violations", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Einloggen" })).toBeVisible();

  expectNoViolations([await scanPage(page, "/sign-in")]);
});

test("the authenticated app pages have no WCAG 2.1 AA violations", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Barrierefrei",
    email: "a11y@e2e.test",
    password: "E2e-passwort-26",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);
  const invoice = await createInvoice(page.request);

  await page.goto("/invoices");
  await expect(
    page.getByRole("heading", { name: "Gespeicherte Rechnungen" }),
  ).toBeVisible();
  await expect(page.getByText(invoice.invoiceNumber)).toBeVisible();
  const results = [await scanPage(page, "/invoices")];

  await page.goto("/invoices/new");
  await expect(
    page.getByRole("heading", { name: "Neue Rechnung" }),
  ).toBeVisible();
  await expect(page.getByLabel("Kundenname / Firmenname")).toBeVisible();
  results.push(await scanPage(page, "/invoices/new"));

  await page.goto("/company");
  await expect(
    page.getByRole("heading", { name: "Unternehmensdaten" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/company"));

  expectNoViolations(results);
});
