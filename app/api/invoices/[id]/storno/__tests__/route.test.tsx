import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findUnique: vi.fn(),
  txFindUnique: vi.fn(),
  queryRaw: vi.fn(),
  logActivity: vi.fn(),
  isAllowedRequestOrigin: vi.fn(),
  companyUpdate: vi.fn(),
  stornoCreate: vi.fn(),
  invoiceUpdate: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/activity-log", () => ({
  logActivity: mocks.logActivity,
}));
vi.mock("@/lib/verify-request-origin", () => ({
  isAllowedRequestOrigin: mocks.isAllowedRequestOrigin,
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
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    invoice: { findUnique: mocks.findUnique },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        $queryRaw: mocks.queryRaw,
        company: { update: mocks.companyUpdate },
        invoice: {
          findUnique: mocks.txFindUnique,
          create: mocks.stornoCreate,
          update: mocks.invoiceUpdate,
        },
      }),
  },
}));

const { POST } = await import("../route");

const original = () => ({
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  companyId: "company-1",
  companySnapshotId: "snap-1",
  documentType: "INVOICE",
  status: "OPEN",
  isPaid: false,
  deliveryMethod: "EMAIL",
  customerId: "cust-1",
  customerNumber: "K-1",
  customerName: "Ada Lovelace",
  customerStreet: "Hauptstraße",
  customerHouseNumber: "1",
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  customerEmail: "ada@example.com",
  customerPhone: null,
  customerIsBusiness: true,
  customerElectronicAddress: "04011000-12345-34",
  customerElectronicAddressScheme: "0204",
  sellerIdentifier: "SUPPLIER-42",
  customerVatId: "DE123456789",
  taxTreatment: "REVERSE_CHARGE",
  items: [
    {
      id: "item-1",
      description: "Beratung",
      quantity: 2,
      unitCode: "HUR",
      unitPrice: 100,
      taxRate: 19,
    },
  ],
  stornos: [],
});

const createdStorno = {
  id: "storno-1",
  invoiceNumber: "STO-2026-0001",
  documentType: "STORNO",
  status: "ISSUED",
  items: [
    {
      id: "storno-item-1",
      description: "Beratung",
      quantity: -2,
      unitPrice: 100,
      taxRate: 19,
    },
  ],
  stornoOf: {
    invoiceNumber: "INV-2026-0001",
    createdAt: new Date("2026-11-01T00:00:00Z"),
  },
};

const post = async (body: unknown, id = "inv-1") => {
  const response = await POST(
    new Request(`http://localhost/api/invoices/${id}/storno`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({ id }) },
  );

  return { response, body: await response.json() };
};

const setInvoice = (invoice: unknown) => {
  mocks.findUnique.mockResolvedValue(invoice);
  mocks.txFindUnique.mockResolvedValue(invoice);
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue({
    user: { id: "user-1", name: "Ada" },
    org: { id: "org-1", companyId: "company-1" },
  });
  mocks.isAllowedRequestOrigin.mockReturnValue(true);
  setInvoice(original());
  mocks.queryRaw.mockResolvedValue([]);
  mocks.companyUpdate.mockResolvedValue({ lastStornoNumber: 1 });
  mocks.stornoCreate.mockResolvedValue(createdStorno);
  mocks.invoiceUpdate.mockResolvedValue({});
  mocks.logActivity.mockResolvedValue(undefined);
});

describe("POST /api/invoices/[id]/storno", () => {
  it("creates a storno document with negative quantities", async () => {
    const { response } = await post({
      items: [{ itemId: "item-1", quantity: 2 }],
    });

    expect(response.status).toBe(201);
    expect(mocks.stornoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          documentType: "STORNO",
          status: "ISSUED",
          stornoOfId: "inv-1",
          invoiceNumber: "STO-2026-0001",
          items: {
            create: [
              expect.objectContaining({
                quantity: -2,
                unitCode: "HUR",
                unitPrice: 100,
                sourceItemId: "item-1",
              }),
            ],
          },
        }),
      }),
    );
  });

  it("keeps the buyer's business status on the correction", async () => {
    setInvoice({
      ...original(),
      customerIsBusiness: false,
    });

    await post({ items: [{ itemId: "item-1", quantity: 2 }] });

    expect(mocks.stornoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ customerIsBusiness: false }),
      }),
    );
  });

  it("keeps the buyer's electronic address and supplier number on the correction", async () => {
    await post({ items: [{ itemId: "item-1", quantity: 2 }] });

    expect(mocks.stornoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerElectronicAddress: "04011000-12345-34",
          customerElectronicAddressScheme: "0204",
          sellerIdentifier: "SUPPLIER-42",
        }),
      }),
    );
  });

  it("keeps the reverse charge treatment and the buyer's VAT identifier on the correction", async () => {
    await post({ items: [{ itemId: "item-1", quantity: 2 }] });

    expect(mocks.stornoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taxTreatment: "REVERSE_CHARGE",
          customerVatId: "DE123456789",
        }),
      }),
    );
  });

  it("cancels the original when everything is reversed", async () => {
    await post({ items: [{ itemId: "item-1", quantity: 2 }] });

    expect(mocks.invoiceUpdate).toHaveBeenCalledWith({
      where: { id: "inv-1" },
      data: { status: "CANCELLED", cancelledAt: expect.any(Date) },
    });
  });

  it("keeps the original open on a partial storno", async () => {
    await post({ items: [{ itemId: "item-1", quantity: 1 }] });

    expect(mocks.invoiceUpdate).not.toHaveBeenCalled();
  });

  it("accounts for quantities that were already stornoed", async () => {
    const invoice = original();
    invoice.stornos = [
      {
        items: [{ sourceItemId: "item-1", quantity: -1 }],
      },
    ] as never;
    setInvoice(invoice);

    const { response, body } = await post({
      items: [{ itemId: "item-1", quantity: 2 }],
    });

    expect(response.status).toBe(409);
    expect(body.error).toBe("stornoExceedsRemaining");
    expect(mocks.stornoCreate).not.toHaveBeenCalled();
  });

  it("rejects a request whose remaining quantity vanished while a concurrent storno committed", async () => {
    // The first read still shows the full quantity; the read under the row lock
    // sees the storno another user just committed.
    const concurrent = original();
    concurrent.stornos = [
      {
        items: [{ sourceItemId: "item-1", quantity: -2 }],
      },
    ] as never;
    mocks.findUnique.mockResolvedValue(original());
    mocks.txFindUnique.mockResolvedValue(concurrent);

    const { response, body } = await post({
      items: [{ itemId: "item-1", quantity: 2 }],
    });

    expect(response.status).toBe(409);
    expect(body.error).toBe("stornoExceedsRemaining");
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
    expect(mocks.companyUpdate).not.toHaveBeenCalled();
    expect(mocks.stornoCreate).not.toHaveBeenCalled();
  });

  it("rejects a storno of a storno document", async () => {
    setInvoice({
      ...original(),
      documentType: "STORNO",
      status: "ISSUED",
    });

    const { response, body } = await post({
      items: [{ itemId: "item-1", quantity: 1 }],
    });

    expect(response.status).toBe(409);
    expect(body.error).toBe("stornoInvalidDocument");
  });

  it("rejects an already cancelled invoice", async () => {
    setInvoice({
      ...original(),
      status: "CANCELLED",
    });

    const { response, body } = await post({
      items: [{ itemId: "item-1", quantity: 1 }],
    });

    expect(response.status).toBe(409);
    expect(body.error).toBe("stornoAlreadyCancelled");
  });

  it("rejects an item that is not part of the invoice", async () => {
    const { response, body } = await post({
      items: [{ itemId: "other", quantity: 1 }],
    });

    expect(response.status).toBe(400);
    expect(body.error).toBe("stornoInvalidItem");
  });
});
