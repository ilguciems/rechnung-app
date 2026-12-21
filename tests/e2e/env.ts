import path from "node:path";

const port = Number(process.env.E2E_PORT ?? 3100);

export const E2E_PORT = port;
export const E2E_BASE_URL =
  process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/** Dedicated database: every run wipes its `public` schema before migrating. */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql://myuser:mypassword@localhost:5432/invoicedb_e2e?schema=public";

export const E2E_OUTBOX_PATH = path.resolve(
  process.cwd(),
  ".e2e",
  "outbox.jsonl",
);

export function assertE2eDatabase(databaseUrl: string) {
  const database = new URL(databaseUrl).pathname.replace(/^\//, "");

  if (!database.includes("e2e")) {
    throw new Error(
      `Refusing to reset "${database}": the e2e database name must contain "e2e".`,
    );
  }
}

export function e2eServerEnv(): Record<string, string> {
  return {
    PORT: String(E2E_PORT),
    DATABASE_URL: E2E_DATABASE_URL,
    BETTER_AUTH_SECRET: "e2e-only-better-auth-secret-0123456789",
    BETTER_AUTH_URL: E2E_BASE_URL,
    NEXT_PUBLIC_BASE_URL: E2E_BASE_URL,
    APP_URL: E2E_BASE_URL,
    DB_ENCRYPTION_KEY: "0123456789abcdef".repeat(4),
    // Placeholders: E2E_EMAIL_OUTBOX keeps auth mail off the network, and a
    // well-formed key lets Ably sign token requests locally.
    MAILJET_API_KEY: "e2e-mailjet-key",
    MAILJET_API_SECRET: "e2e-mailjet-secret",
    EMAIL_FROM: "e2e@example.invalid",
    ABLY_API_KEY: "e2eapp.e2ekey:e2esecret",
    E2E_EMAIL_OUTBOX: E2E_OUTBOX_PATH,
    E2E_DISABLE_RATE_LIMIT: "true",
  };
}
