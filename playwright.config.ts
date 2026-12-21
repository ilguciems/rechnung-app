import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, e2eServerEnv } from "./tests/e2e/env";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // One database, one server: specs share state and run in order.
  workers: 1,
  fullyParallel: false,
  // A retry would re-run the first-user test against an already seeded database.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: E2E_BASE_URL,
    // LanguageSwitcher seeds NEXT_LOCALE from navigator.language.
    locale: "de-DE",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm build && pnpm exec next start",
    url: E2E_BASE_URL,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: e2eServerEnv(),
  },
});
