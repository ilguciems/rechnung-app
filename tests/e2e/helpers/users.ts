import { request } from "@playwright/test";
import { E2E_BASE_URL } from "../env";
import { queryDb } from "./db";
import { linkFromEmail, waitForEmail } from "./outbox";

export type E2eUser = {
  name: string;
  email: string;
  password: string;
};

export async function signUpApi(user: E2eUser): Promise<void> {
  const api = await request.newContext({ baseURL: E2E_BASE_URL });
  try {
    const res = await api.post("/api/auth/sign-up/email", {
      headers: { Origin: E2E_BASE_URL },
      data: { name: user.name, email: user.email, password: user.password },
    });

    if (!res.ok()) {
      throw new Error(`sign-up failed: ${res.status()} ${await res.text()}`);
    }
  } finally {
    await api.dispose();
  }
}

export async function openEmailLink(email: string, subjectPart: string) {
  const mail = await waitForEmail(email, subjectPart);
  const api = await request.newContext({ baseURL: E2E_BASE_URL });
  try {
    const res = await api.get(linkFromEmail(mail));
    if (!res.ok()) {
      throw new Error(
        `opening the emailed link failed: ${res.status()} ${await res.text()}`,
      );
    }
  } finally {
    await api.dispose();
  }
}

export async function createVerifiedUser(
  user: E2eUser,
  options: { globalRole?: "admin" | "user" } = {},
): Promise<void> {
  await signUpApi(user);
  await openEmailLink(user.email, "Bestätigen Sie Ihre E-Mail-Adresse");

  if (options.globalRole) {
    await queryDb('UPDATE "user" SET role = $1 WHERE email = $2', [
      options.globalRole,
      user.email,
    ]);
  }
}
