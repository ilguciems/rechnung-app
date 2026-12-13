import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findFirst: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    organization: { findFirst: mocks.findFirst },
    $transaction: mocks.transaction,
  },
}));
vi.mock("ably", () => ({
  default: {
    Rest: class {
      channels = { get: () => ({ publish: vi.fn() }) };
    },
  },
}));

const { POST } = await import("../route");

const body = {
  customerName: "Beispielkunde",
  customerStreet: "Kundenstraße",
  customerHouseNumber: "1",
  customerCity: "Berlin",
  customerZipCode: "10115",
  customerCountry: "DE",
  items: [{ description: "Beratung", quantity: 1, unitPrice: 100 }],
};

const create = (payload: Record<string, unknown> = body) =>
  POST(
    new Request("http://localhost/api/invoices", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.findFirst.mockResolvedValue({
    id: "org-1",
    mailjet: { isEnabled: true, publicKeyEnc: "enc", privateKeyEnc: "enc" },
    company: { id: "company-1", name: "Beispielfirma" },
  });
});

describe("POST /api/invoices", () => {
  it("rejects a request without a session", async () => {
    mocks.getSession.mockResolvedValue(null);

    expect((await create()).status).toBe(401);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("requires the customer email when email delivery is enabled", async () => {
    const response = await create();

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "customerEmailRequired" });
    // Nothing is written: without an address the invoice could only go by post,
    // and the channel is frozen at creation.
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects a unit code the e-invoice standard does not know", async () => {
    const response = await create({
      ...body,
      customerEmail: "kunde@example.com",
      items: [{ ...body.items[0], unitCode: "PCS" }],
    });

    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("accepts an invoice without an address when the keys are gone", async () => {
    // Same rule as the mail status the form reads: enabled without keys is not
    // "email is on", so the field stays optional and must not be refused here.
    mocks.findFirst.mockResolvedValue({
      id: "org-1",
      mailjet: { isEnabled: true, publicKeyEnc: null, privateKeyEnc: null },
      company: { id: "company-1", name: "Beispielfirma" },
    });

    expect((await create()).status).not.toBe(400);
  });
});
