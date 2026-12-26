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

async function toggleTheme(page: Page) {
  await page.getByRole("button", { name: "Theme wechseln" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  // Wait for the theme colour transition before axe reads computed colours.
  await expect(
    page.getByRole("button", { name: /Sprache wechseln/ }),
  ).toHaveCSS("color", "rgb(255, 255, 255)");
}

async function focusedRing(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return null;

    const style = getComputedStyle(element);
    const probe = document.createElement("span");
    probe.style.color = "var(--foreground)";
    document.body.appendChild(probe);
    const ink = getComputedStyle(probe).color;
    probe.remove();

    return {
      width: style.outlineWidth,
      style: style.outlineStyle,
      color: style.outlineColor,
      offset: style.outlineOffset,
      ink,
    };
  });
}

async function tabTo(page: Page, tagName: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() => document.activeElement?.tagName);
    if (active === tagName) return;
  }

  throw new Error(`Tab never reached a ${tagName}`);
}

async function expectInvalidFieldFeedback(page: Page, theme: string) {
  const input = page.locator("#customerName");
  await input.focus();

  const { borderColor, labelColor, expectedBorder, expectedLabel } =
    await page.evaluate(() => {
      const field = document.getElementById("customerName");
      const label = document.querySelector('label[for="customerName"]');
      const probe = document.createElement("span");
      probe.className =
        "border border-red-500 dark:border-red-400 text-red-700 dark:text-red-400";
      document.body.appendChild(probe);

      const probeStyle = getComputedStyle(probe);
      const result = {
        borderColor: field ? getComputedStyle(field).borderTopColor : "",
        labelColor: label ? getComputedStyle(label).color : "",
        expectedBorder: probeStyle.borderTopColor,
        expectedLabel: probeStyle.color,
      };
      probe.remove();

      return result;
    });

  expect(borderColor, `${theme}: invalid field border`).toBe(expectedBorder);
  expect(labelColor, `${theme}: invalid field label`).toBe(expectedLabel);
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, clientWidth, offenders } = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;

    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: width,
      offenders: [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);

          return (
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            (rect.right > width + 1 || rect.left < -1)
          );
        })
        .slice(0, 8)
        .map(
          (element) =>
            `${element.tagName.toLowerCase()} "${element.className.toString().slice(0, 120)}"`,
        ),
    };
  });

  expect(
    scrollWidth,
    `${label} overflows horizontally by ${scrollWidth - clientWidth}px\n${offenders.join("\n")}`,
  ).toBeLessThanOrEqual(clientWidth + 1);
}

test("the sign-in page has no WCAG 2.1 AA violations in light or dark theme", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Einloggen" })).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Zum Inhalt springen" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  const results = [await scanPage(page, "/sign-in (light)")];

  await toggleTheme(page);
  results.push(await scanPage(page, "/sign-in (dark)"));

  expectNoViolations(results);
});

test("the authenticated app pages have no WCAG 2.1 AA violations", async ({
  page,
}) => {
  test.setTimeout(120_000);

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

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  const results = [await scanPage(page, "/ (light)")];

  await page.goto("/invoices");
  await expect(
    page.getByRole("heading", { name: "Gespeicherte Rechnungen" }),
  ).toBeVisible();
  await expect(page.getByText(invoice.invoiceNumber)).toBeVisible();
  results.push(await scanPage(page, "/invoices (light)"));

  await page.goto("/invoices/new");
  await expect(
    page.getByRole("heading", { name: "Neue Rechnung" }),
  ).toBeVisible();
  await expect(page.getByLabel("Kundenname / Firmenname")).toBeVisible();
  results.push(await scanPage(page, "/invoices/new (light)"));

  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Name ist erforderlich")).toBeVisible();
  results.push(await scanPage(page, "/invoices/new validation errors (light)"));
  await expectInvalidFieldFeedback(page, "light");

  await page.goto("/company");
  await expect(
    page.getByRole("heading", { name: "Unternehmensdaten" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/company (light)"));

  await page.getByRole("button", { name: "Logo hinzufügen" }).click();
  await expect(page).toHaveURL(/\/company\/logo$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmenslogo" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/company/logo (light)"));
  await page.getByRole("link", { name: "Zurück zu Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);

  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await page.getByLabel("Firmenname").fill("E2E Barrierefrei GmbH Neu");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(
    page.getByRole("dialog", { name: "Firmendaten speichern?" }),
  ).toBeVisible();
  results.push(await scanPage(page, "company change modal (light)"));
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(
    page.getByRole("dialog", { name: "Änderungen verwerfen?" }),
  ).toBeVisible();
  results.push(await scanPage(page, "discard changes modal (light)"));
  await page.getByRole("button", { name: "Verwerfen" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
  ).toBeVisible();

  await toggleTheme(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  results.push(await scanPage(page, "/ (dark)"));

  await page.goto("/invoices");
  await expect(
    page.getByRole("heading", { name: "Gespeicherte Rechnungen" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/invoices (dark)"));

  await page.goto("/invoices/new");
  await expect(
    page.getByRole("heading", { name: "Neue Rechnung" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/invoices/new (dark)"));

  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Name ist erforderlich")).toBeVisible();
  results.push(await scanPage(page, "/invoices/new validation errors (dark)"));
  await expectInvalidFieldFeedback(page, "dark");

  await page.goto("/company");
  await expect(
    page.getByRole("heading", { name: "Unternehmensdaten" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/company (dark)"));

  await page.getByRole("button", { name: "Logo hinzufügen" }).click();
  await expect(page).toHaveURL(/\/company\/logo$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Unternehmenslogo" }),
  ).toBeVisible();
  results.push(await scanPage(page, "/company/logo (dark)"));
  await page.getByRole("link", { name: "Zurück zu Unternehmen" }).click();
  await expect(page).toHaveURL(/\/company$/);

  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await page.getByLabel("Firmenname").fill("E2E Barrierefrei GmbH Dunkel");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(
    page.getByRole("dialog", { name: "Firmendaten speichern?" }),
  ).toBeVisible();
  results.push(await scanPage(page, "company change modal (dark)"));
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(
    page.getByRole("dialog", { name: "Änderungen verwerfen?" }),
  ).toBeVisible();
  results.push(await scanPage(page, "discard changes modal (dark)"));
  await page.getByRole("button", { name: "Verwerfen" }).click();

  expectNoViolations(results);
});

test("keyboard focus draws the same neutral ring on links, inputs and buttons", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Einloggen" })).toBeVisible();

  for (const theme of ["light", "dark"] as const) {
    if (theme === "dark") await toggleTheme(page);

    const ring = async (tagName: string) => {
      await tabTo(page, tagName);
      const focused = await focusedRing(page);

      expect(focused, `${theme}: focus ring on ${tagName}`).toMatchObject({
        width: "2px",
        style: "solid",
        offset: "2px",
      });
      expect(focused?.color, `${theme}: ring colour on ${tagName}`).toBe(
        focused?.ink,
      );

      return focused?.color;
    };

    const inputColor = await ring("INPUT");
    expect(await ring("BUTTON"), `${theme}: button ring`).toBe(inputColor);
    expect(await ring("A"), `${theme}: link ring`).toBe(inputColor);
  }
});

test("clickable controls show a pointer and blocked ones not-allowed", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Einloggen" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Theme wechseln" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(page.getByRole("button", { name: "Einloggen" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(page.locator("#email")).toHaveCSS("cursor", "text");

  // Hold the pending submit until the disabled cursor has been read.
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/sign-in/email", async (route) => {
    await gate;
    await route.fulfill({ status: 401, json: { error: "invalid" } });
  });

  await page.locator("#email").fill("cursor@e2e.test");
  await page.locator("#password").fill("falsch123");
  await page.getByRole("button", { name: "Einloggen" }).click();

  await expect(
    page.getByRole("link", { name: "Ich habe kein Konto" }),
  ).toHaveCSS("cursor", "not-allowed");
  await expect(page.getByRole("button", { name: "Einloggen" })).toHaveCSS(
    "cursor",
    "not-allowed",
  );

  release();
  await expect(page.getByRole("button", { name: "Einloggen" })).toBeEnabled();
});

test("the key pages reflow at 320 px without horizontal scrolling", async ({
  page,
}) => {
  const user: E2eUser = {
    name: "E2E Reflow",
    email: "reflow@e2e.test",
    password: "E2e-passwort-27",
  };

  await createVerifiedUser(user);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Einloggen" })).toBeVisible();
  await expectNoHorizontalOverflow(page, "/sign-in");

  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await expectNoHorizontalOverflow(page, "/onboarding");

  await createCompany(page.request);
  await createInvoice(page.request);

  for (const [path, heading] of [
    ["/", "Dashboard"],
    ["/invoices", "Gespeicherte Rechnungen"],
    ["/invoices/new", "Neue Rechnung"],
    ["/company", "Unternehmensdaten"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expectNoHorizontalOverflow(page, path);
  }
});

test("reduced motion turns off the loading animations", async ({ page }) => {
  const user: E2eUser = {
    name: "E2E Reduced Motion",
    email: "reduced-motion@e2e.test",
    password: "E2e-passwort-29",
  };

  await createVerifiedUser(user);
  await signIn(page, user.email, user.password);
  await expect(page).toHaveURL(/\/onboarding$/);
  await createCompany(page.request);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/company", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });

  await page.goto("/company", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Unternehmensdaten werden geladen..."),
  ).toBeVisible();

  const animations = await page
    .locator(".animate-spin")
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).animationName),
    );
  expect(animations.length).toBeGreaterThan(0);
  expect(animations.every((name) => name === "none")).toBe(true);

  await expect(
    page.getByRole("heading", { name: "Unternehmensdaten" }),
  ).toBeVisible();
});
