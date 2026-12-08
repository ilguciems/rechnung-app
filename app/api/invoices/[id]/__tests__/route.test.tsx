import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  logActivity: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    invoice: {
      findUnique: mocks.findUnique,
      update: mocks.update,
    },
  },
}));

vi.mock("@/lib/activity-log", () => ({
  logActivity: mocks.logActivity,
}));

vi.mock("ably", () => ({
  default: {
    Rest: class {
      channels = {
        get: () => ({ publish: vi.fn().mockResolvedValue(undefined) }),
      };
    },
  },
}));

const { PATCH } = await import("../route");

const patch = async (body: unknown, id = "inv-1") => {
  const response = await PATCH(
    new Request(`http://localhost/api/invoices/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({ id }) },
  );

  return { response, body: await response.json() };
};

const invoiceRow = (overrides: Record<string, unknown> = {}) => ({
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  status: "PAID",
  isPaid: true,
  paidAt: new Date("2026-12-01T00:00:00.000Z"),
  paymentMethod: "Überweisung",
  items: [],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.logActivity.mockResolvedValue(undefined);
});

describe("PATCH /api/invoices/[id]", () => {
  it("marks an open invoice as paid and keeps both status and isPaid in sync", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "OPEN",
      paidAt: null,
      paymentMethod: null,
    });
    mocks.update.mockResolvedValue(invoiceRow());

    const { response } = await patch({
      isPaid: true,
      paymentMethod: "Überweisung",
    });

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1" },
        data: expect.objectContaining({
          isPaid: true,
          status: "PAID",
          paymentMethod: "Überweisung",
        }),
      }),
    );
  });

  it("stores the receipt date the user entered instead of the current time", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "OPEN",
      paidAt: null,
      paymentMethod: null,
    });
    mocks.update.mockResolvedValue(invoiceRow());

    await patch({ isPaid: true, paidAt: "2026-11-15T00:00:00.000Z" });

    const data = mocks.update.mock.calls[0][0].data;

    expect(data.paidAt).toBeInstanceOf(Date);
    expect(data.paidAt.toISOString()).toBe("2026-11-15T00:00:00.000Z");
  });

  it("reverts to OPEN and clears the payment fields", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "PAID",
      paidAt: new Date("2026-12-01T00:00:00.000Z"),
      paymentMethod: "Überweisung",
    });
    mocks.update.mockResolvedValue(
      invoiceRow({
        status: "OPEN",
        isPaid: false,
        paidAt: null,
        paymentMethod: null,
      }),
    );

    const { response } = await patch({ isPaid: false });

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isPaid: false,
          status: "OPEN",
          paidAt: null,
          paymentMethod: null,
        }),
      }),
    );
  });

  it("writes the status transition to the audit trail", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "OPEN",
      paidAt: null,
      paymentMethod: null,
    });
    mocks.update.mockResolvedValue(invoiceRow());

    await patch({ isPaid: true });

    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE",
        entityType: "INVOICE",
        entityId: "inv-1",
        metadata: expect.objectContaining({
          changes: expect.objectContaining({
            status: { old: "OPEN", new: "PAID" },
          }),
        }),
      }),
    );
  });

  it.each(["CANCELLED", "ISSUED"])(
    "rejects payment changes on a %s document",
    async (status) => {
      mocks.findUnique.mockResolvedValue({
        id: "inv-1",
        status,
        paidAt: null,
        paymentMethod: null,
      });

      const { response, body } = await patch({ isPaid: true });

      expect(response.status).toBe(409);
      expect(body.error).toBe("invoiceNotPayable");
      expect(mocks.update).not.toHaveBeenCalled();
    },
  );

  it("rejects turning a paid-at-issue invoice back to open", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "inv-1",
      status: "PAID",
      paidAtIssue: true,
      paidAt: new Date("2026-12-01T00:00:00.000Z"),
      paymentMethod: null,
    });

    const { response, body } = await patch({ isPaid: false });

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoicePaidAtIssue");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("returns 404 when the invoice belongs to another company", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const { response, body } = await patch({ isPaid: true });

    expect(response.status).toBe(404);
    expect(body.error).toBe("noInvoiceFound");
  });

  it("scopes the lookup to the session company", async () => {
    mocks.findUnique.mockResolvedValue(null);

    await patch({ isPaid: true });

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1", companyId: "company-1" },
      }),
    );
  });

  it("returns 401 without a company in the session", async () => {
    mocks.getAuthData.mockResolvedValue({
      user: { id: "user-1", name: "Ada" },
      org: null,
    });

    const { response } = await patch({ isPaid: true });

    expect(response.status).toBe(401);
  });
});
