import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  logActivity: vi.fn(),
  resolveCustomer: vi.fn(),
  transaction: vi.fn(),
  stornoFindFirst: vi.fn(),
  updateMany: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  itemDeleteMany: vi.fn(),
  itemCreateMany: vi.fn(),
  archiveFindFirst: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));

vi.mock("@/lib/customer", () => ({
  resolveCustomer: mocks.resolveCustomer,
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    invoice: {
      findUnique: mocks.findUnique,
      update: mocks.update,
      findFirst: mocks.stornoFindFirst,
    },
    $transaction: mocks.transaction,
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

const { PATCH, PUT } = await import("../route");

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

describe("PATCH /api/invoices/[id] (refund date)", () => {
  const stornoRow = (overrides: Record<string, unknown> = {}) => ({
    id: "st-1",
    invoiceNumber: "STO-2026-0001",
    documentType: "STORNO",
    status: "ISSUED",
    refundedAt: null,
    stornoOf: { isPaid: true },
    ...overrides,
  });

  it("records the refund date on a storno of a paid invoice", async () => {
    mocks.findUnique.mockResolvedValue(stornoRow());
    mocks.update.mockResolvedValue(
      invoiceRow({
        id: "st-1",
        invoiceNumber: "STO-2026-0001",
        documentType: "STORNO",
        status: "ISSUED",
        refundedAt: new Date("2026-12-21T00:00:00.000Z"),
      }),
    );

    const { response } = await patch({ refundedAt: "2026-12-21" }, "st-1");

    expect(response.status).toBe(200);
    const data = mocks.update.mock.calls[0][0].data;
    expect(data.refundedAt).toBeInstanceOf(Date);
    expect(data.refundedAt.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    // Bookkeeping only: the document itself is untouched.
    expect(data).toEqual({ refundedAt: expect.any(Date) });

    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE",
        entityType: "INVOICE",
        entityId: "st-1",
        metadata: expect.objectContaining({
          type: "storno",
          invoiceNumber: "STO-2026-0001",
          changes: {
            refundedAt: {
              old: null,
              new: "2026-12-21T00:00:00.000Z",
            },
          },
        }),
      }),
    );
  });

  it("moves the refund date and can clear it", async () => {
    mocks.findUnique.mockResolvedValue(
      stornoRow({ refundedAt: new Date("2026-12-21T00:00:00.000Z") }),
    );
    mocks.update.mockResolvedValue(
      invoiceRow({
        id: "st-1",
        invoiceNumber: "STO-2026-0001",
        documentType: "STORNO",
        status: "ISSUED",
        refundedAt: null,
      }),
    );

    const { response } = await patch({ refundedAt: null }, "st-1");

    expect(response.status).toBe(200);
    expect(mocks.update.mock.calls[0][0].data).toEqual({ refundedAt: null });
    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          changes: {
            refundedAt: {
              old: "2026-12-21T00:00:00.000Z",
              new: null,
            },
          },
        }),
      }),
    );
  });

  it("refuses a refund date on a document that is not a storno", async () => {
    mocks.findUnique.mockResolvedValue(
      stornoRow({
        id: "inv-1",
        documentType: "INVOICE",
        status: "PAID",
        stornoOf: null,
      }),
    );

    const { response, body } = await patch(
      { refundedAt: "2026-12-21" },
      "inv-1",
    );

    expect(response.status).toBe(409);
    expect(body.error).toBe("refundOnlyForStorno");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses a refund date when the original invoice was not paid", async () => {
    mocks.findUnique.mockResolvedValue(
      stornoRow({ stornoOf: { isPaid: false } }),
    );

    const { response, body } = await patch(
      { refundedAt: "2026-12-21" },
      "st-1",
    );

    expect(response.status).toBe(409);
    expect(body.error).toBe("refundOriginalNotPaid");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses a malformed date", async () => {
    const { response } = await patch({ refundedAt: "21.12.2026" }, "st-1");

    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("PUT /api/invoices/[id] (draft edit)", () => {
  const draft = (overrides: Record<string, unknown> = {}) => ({
    id: "inv-1",
    invoiceNumber: "INV-2026-0001",
    companyId: "company-1",
    documentType: "INVOICE",
    status: "OPEN",
    createdByUserId: "user-1",
    dispatchedAt: null,
    invoiceSentAt: null,
    deliveryMethod: "POST",
    customerName: "Alt",
    customerStreet: "Altstraße",
    customerHouseNumber: "1",
    customerAddressSupplement: null,
    customerZipCode: "10115",
    customerCity: "Berlin",
    customerCountry: "DE",
    customerEmail: null,
    customerPhone: null,
    customerIsBusiness: true,
    customerElectronicAddress: null,
    customerElectronicAddressScheme: null,
    sellerIdentifier: null,
    customerVatId: null,
    taxTreatment: "STANDARD",
    buyerReference: null,
    serviceDate: null,
    items: [
      {
        id: "item-1",
        description: "Beratung",
        quantity: 1,
        unitCode: "HUR",
        unitPrice: 100,
        taxRate: 19,
      },
    ],
    companySnapshot: { isSubjectToVAT: true },
    stornos: [],
    archives: [],
    ...overrides,
  });

  const putBody = {
    customerName: "Neu",
    customerStreet: "Neustraße",
    customerHouseNumber: "2",
    customerZipCode: "10115",
    customerCity: "Berlin",
    customerCountry: "DE",
    customerEmail: "neu@example.com",
    customerIsBusiness: true,
    items: [
      {
        description: "Beratung",
        quantity: 2,
        unitCode: "HUR",
        unitPrice: 120,
        taxRate: 19,
      },
    ],
  };

  const put = async (body: unknown, id = "inv-1") => {
    const response = await PUT(
      new Request(`http://localhost/api/invoices/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ id }) },
    );

    return { response, body: await response.json() };
  };

  beforeEach(() => {
    mocks.resolveCustomer.mockResolvedValue({
      id: "cust-1",
      customerNumber: "KND-0001",
    });
    mocks.archiveFindFirst.mockResolvedValue(null);
    mocks.stornoFindFirst.mockResolvedValue(null);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.itemDeleteMany.mockResolvedValue({ count: 1 });
    mocks.itemCreateMany.mockResolvedValue({ count: 1 });
    mocks.findUniqueOrThrow.mockResolvedValue({
      id: "inv-1",
      invoiceNumber: "INV-2026-0001",
      items: [],
    });
    mocks.transaction.mockImplementation(
      async (callback: (tx: unknown) => unknown) =>
        callback({
          documentArchive: { findFirst: mocks.archiveFindFirst },
          invoice: {
            findFirst: mocks.stornoFindFirst,
            updateMany: mocks.updateMany,
            findUniqueOrThrow: mocks.findUniqueOrThrow,
          },
          item: {
            deleteMany: mocks.itemDeleteMany,
            createMany: mocks.itemCreateMany,
          },
        }),
    );
  });

  it("edits an untouched draft and replaces its items", async () => {
    mocks.findUnique.mockResolvedValue(draft());

    const { response } = await put(putBody);

    expect(response.status).toBe(200);
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "inv-1",
          status: "OPEN",
          dispatchedAt: null,
          invoiceSentAt: null,
        }),
        data: expect.objectContaining({
          customerName: "Neu",
          customerEmail: "neu@example.com",
          customerId: "cust-1",
          customerNumber: "KND-0001",
        }),
      }),
    );
    expect(mocks.itemDeleteMany).toHaveBeenCalledWith({
      where: { invoiceId: "inv-1" },
    });
    expect(mocks.itemCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          description: "Beratung",
          quantity: 2,
          unitCode: "HUR",
          unitPrice: 120,
          invoiceId: "inv-1",
        }),
      ],
    });
    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE",
        entityType: "INVOICE",
        entityId: "inv-1",
        metadata: expect.objectContaining({
          changes: expect.objectContaining({
            customerName: { old: "Alt", new: "Neu" },
          }),
        }),
      }),
    );
  });

  it("stores the electronic address, its scheme and the supplier number with the draft", async () => {
    mocks.findUnique.mockResolvedValue(draft());

    await put({
      ...putBody,
      customerElectronicAddress: "04011000-12345-34",
      customerElectronicAddressScheme: "0204",
      sellerIdentifier: "SUPPLIER-42",
    });

    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerElectronicAddress: "04011000-12345-34",
          customerElectronicAddressScheme: "0204",
          sellerIdentifier: "SUPPLIER-42",
        }),
      }),
    );
  });

  it("stores the reverse charge treatment and the buyer's VAT identifier with the draft", async () => {
    mocks.findUnique.mockResolvedValue(draft());

    await put({
      ...putBody,
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "de123456789",
    });

    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taxTreatment: "REVERSE_CHARGE",
          customerVatId: "DE123456789",
        }),
      }),
    );
  });

  it("refuses reverse charge on a draft of a company that charges no VAT", async () => {
    mocks.findUnique.mockResolvedValue(
      draft({ companySnapshot: { isSubjectToVAT: false } }),
    );

    const { response, body } = await put({
      ...putBody,
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "DE123456789",
    });

    expect(response.status).toBe(400);
    expect(body.error).toBe("reverseChargeNotVatLiable");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a dispatched invoice", async () => {
    mocks.findUnique.mockResolvedValue(
      draft({ dispatchedAt: new Date("2026-12-01T00:00:00.000Z") }),
    );

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceAlreadyDispatched");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("refuses an archived invoice", async () => {
    mocks.findUnique.mockResolvedValue(draft({ archives: [{ id: "a1" }] }));

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceEditArchived");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a stornoed invoice", async () => {
    mocks.findUnique.mockResolvedValue(draft({ stornos: [{ id: "s1" }] }));

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceEditHasStorno");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a paid invoice", async () => {
    mocks.findUnique.mockResolvedValue(draft({ status: "PAID" }));

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceEditNotOpen");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("refuses any document that is not an invoice", async () => {
    mocks.findUnique.mockResolvedValue(draft({ documentType: "STORNO" }));

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceNotEditable");
  });

  it("refuses another user's invoice for a member", async () => {
    mocks.getAuthData.mockResolvedValue({
      user: { id: "user-1", name: "Ada" },
      org: { id: "org-1", companyId: "company-1", role: "member" },
    });
    mocks.findUnique.mockResolvedValue(draft({ createdByUserId: "user-2" }));

    const { response, body } = await put(putBody);

    expect(response.status).toBe(403);
    expect(body.error).toBe("invoiceEditOtherUser");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("answers 409 when a dispatch closes the draft in the meantime", async () => {
    mocks.findUnique.mockResolvedValue(draft());
    mocks.updateMany.mockResolvedValue({ count: 0 });

    const { response, body } = await put(putBody);

    expect(response.status).toBe(409);
    expect(body.error).toBe("invoiceEditConflict");
    expect(mocks.itemCreateMany).not.toHaveBeenCalled();
  });

  it("returns 404 when the invoice belongs to another company", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const { response, body } = await put(putBody);

    expect(response.status).toBe(404);
    expect(body.error).toBe("noInvoiceFound");
  });

  it("keeps the tax rate off the items for a company that charges no VAT", async () => {
    mocks.findUnique.mockResolvedValue(
      draft({ companySnapshot: { isSubjectToVAT: false } }),
    );

    await put(putBody);

    expect(mocks.itemCreateMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ taxRate: null })],
    });
  });
});
