import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { assertE2eDatabase, E2E_DATABASE_URL, E2E_OUTBOX_PATH } from "./env";

export default async function globalSetup() {
  assertE2eDatabase(E2E_DATABASE_URL);

  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }

  const migrate = spawnSync("pnpm exec prisma migrate deploy", {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });

  if (migrate.status !== 0) {
    throw new Error("prisma migrate deploy failed for the e2e database");
  }

  await mkdir(path.dirname(E2E_OUTBOX_PATH), { recursive: true });
  await writeFile(E2E_OUTBOX_PATH, "");
}
