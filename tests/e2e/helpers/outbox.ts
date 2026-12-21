import { readFile } from "node:fs/promises";
import { E2E_OUTBOX_PATH } from "../env";

export type OutboxEmail = {
  to: string;
  subject: string;
  text: string;
};

async function readOutbox(): Promise<OutboxEmail[]> {
  const raw = await readFile(E2E_OUTBOX_PATH, "utf8").catch(() => "");

  return raw
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as OutboxEmail);
}

export async function waitForEmail(
  to: string,
  subjectPart: string,
  predicate?: (email: OutboxEmail) => boolean,
): Promise<OutboxEmail> {
  const deadline = Date.now() + 10_000;
  const recipient = to.toLowerCase();

  while (Date.now() < deadline) {
    const emails = await readOutbox();
    const match = emails.find(
      (email) =>
        email.to.toLowerCase() === recipient &&
        email.subject.includes(subjectPart) &&
        (!predicate || predicate(email)),
    );

    if (match) return match;

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error(
    `No email to ${to} with subject containing "${subjectPart}" in ${E2E_OUTBOX_PATH}`,
  );
}

export function linkFromEmail(email: OutboxEmail): string {
  const match = email.text.match(/https?:\/\/\S+/);

  if (!match) {
    throw new Error(`No link in email "${email.subject}"`);
  }

  return match[0];
}
