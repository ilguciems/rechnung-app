import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/app/generated/prisma/client";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findFirst: vi.fn(),
  transaction: vi.fn(),
  memberFindFirst: vi.fn(),
  invoiceFindMany: vi.fn(),
  invoiceCount: vi.fn(),
  resolveCustomer: vi.fn(),
  snapshotFindFirst: vi.fn(),
  companyUpdate: vi.fn(),
  companyUpdateMany: vi.fn(),
  invoiceCreate: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/lib/customer", () => ({
  resolveCustomer: mocks.resolveCustomer,
}));
vi.mock("@/lib/activity-log", () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    organization: { findFirst: mocks.findFirst },
    organizationMember: { findFirst: mocks.memberFindFirst },
    invoice: {
      findMany: mocks.invoiceFindMany,
      count: mocks.invoiceCount,
      create: mocks.invoiceCreate,
    },
    companySnapshot: { findFirst: mocks.snapshotFindFirst },
    company: { updateMany: mocks.companyUpdateMany },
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

const { GET, POST } = await import("../route");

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

  it("freezes the customer's electronic address, scheme and supplier number on the invoice", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "org-1",
      mailjet: { isEnabled: true, publicKeyEnc: null, privateKeyEnc: null },
      company: {
        id: "company-1",
        name: "Beispielfirma",
        isSubjectToVAT: false,
      },
    });
    mocks.snapshotFindFirst.mockResolvedValue({ id: "snap-1" });
    mocks.resolveCustomer.mockResolvedValue({
      id: "cust-1",
      customerNumber: "KND-0001",
    });
    mocks.companyUpdate.mockResolvedValue({ lastInvoiceNumber: 1 });
    mocks.invoiceCreate.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "inv-1",
        items: [],
        ...data,
      }),
    );
    mocks.transaction.mockImplementation(
      async (callback: (tx: unknown) => unknown) =>
        callback({
          company: { update: mocks.companyUpdate },
          invoice: { create: mocks.invoiceCreate },
        }),
    );

    await create({
      ...body,
      customerElectronicAddress: "04011000-12345-34",
      customerElectronicAddressScheme: "0204",
      sellerIdentifier: "SUPPLIER-42",
    });

    expect(mocks.invoiceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerElectronicAddress: "04011000-12345-34",
          customerElectronicAddressScheme: "0204",
          sellerIdentifier: "SUPPLIER-42",
        }),
      }),
    );
    expect(mocks.resolveCustomer).toHaveBeenCalledWith(
      "company-1",
      expect.objectContaining({ name: "Beispielkunde" }),
      expect.objectContaining({
        electronicAddress: "04011000-12345-34",
        electronicAddressScheme: "0204",
        sellerIdentifier: "SUPPLIER-42",
      }),
    );
  });
  it("freezes the reverse charge treatment and the buyer's VAT identifier", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "org-1",
      mailjet: { isEnabled: true, publicKeyEnc: null, privateKeyEnc: null },
      company: { id: "company-1", name: "Beispielfirma", isSubjectToVAT: true },
    });
    mocks.snapshotFindFirst.mockResolvedValue({ id: "snap-1" });
    mocks.resolveCustomer.mockResolvedValue({
      id: "cust-1",
      customerNumber: "KND-0001",
    });
    mocks.companyUpdate.mockResolvedValue({ lastInvoiceNumber: 1 });
    mocks.invoiceCreate.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "inv-1",
        items: [],
        ...data,
      }),
    );
    mocks.transaction.mockImplementation(
      async (callback: (tx: unknown) => unknown) =>
        callback({
          company: { update: mocks.companyUpdate },
          invoice: { create: mocks.invoiceCreate },
        }),
    );

    await create({
      ...body,
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "de123456789",
    });

    expect(mocks.invoiceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taxTreatment: "REVERSE_CHARGE",
          // Normalised: the schema accepted the lower-case form, the row says
          // what a VAT identifier looks like.
          customerVatId: "DE123456789",
        }),
      }),
    );
  });

  it("retries once after lifting the counter past a collided number", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "org-1",
      mailjet: { isEnabled: true, publicKeyEnc: null, privateKeyEnc: null },
      company: { id: "company-1", name: "Beispielfirma" },
    });
    mocks.snapshotFindFirst.mockResolvedValue({ id: "snap-1" });
    mocks.resolveCustomer.mockResolvedValue({
      id: "cust-1",
      customerNumber: "KND-0001",
    });
    mocks.companyUpdate
      .mockResolvedValueOnce({ lastInvoiceNumber: 6 })
      .mockResolvedValueOnce({ lastInvoiceNumber: 7 });
    mocks.companyUpdateMany.mockResolvedValue({ count: 1 });
    mocks.invoiceCreate
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
          meta: { target: ["invoiceNumber", "companyId"] },
        }),
      )
      .mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({
          ...data,
          id: "inv-1",
          items: [],
        }),
      );
    mocks.transaction.mockImplementation(
      async (callback: (tx: unknown) => unknown) =>
        callback({
          company: { update: mocks.companyUpdate },
          invoice: { create: mocks.invoiceCreate },
        }),
    );

    const response = await create();

    expect(response.status).toBe(200);
    // The counter stopped behind an existing INV-0006: lift it to 6, so the
    // retry hands out 7 instead of failing forever with P2002.
    expect(mocks.companyUpdateMany).toHaveBeenCalledWith({
      where: { id: "company-1", lastInvoiceNumber: { lt: 6 } },
      data: { lastInvoiceNumber: 6 },
    });
    expect(mocks.invoiceCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          invoiceNumber: `INV-${new Date().getFullYear()}-0007`,
        }),
      }),
    );
  });

  it("refuses reverse charge for a company that does not charge VAT", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "org-1",
      mailjet: { isEnabled: true, publicKeyEnc: null, privateKeyEnc: null },
      company: {
        id: "company-1",
        name: "Beispielfirma",
        isSubjectToVAT: false,
      },
    });

    const response = await create({
      ...body,
      taxTreatment: "REVERSE_CHARGE",
      customerVatId: "DE123456789",
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "reverseChargeNotVatLiable",
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

describe("GET /api/invoices", () => {
  const listRow = (overrides: Record<string, unknown> = {}) => ({
    id: "inv-1",
    invoiceNumber: "INV-2026-0001",
    status: "OPEN",
    documentType: "INVOICE",
    dispatchedAt: null,
    invoiceSentAt: null,
    createdByUserId: "user-1",
    customerIsBusiness: true,
    customerEmail: "kunde@example.com",
    createdAt: new Date("2026-01-02T09:00:00Z"),
    items: [],
    stornoOf: null,
    stornos: [],
    archives: [],
    companySnapshot: { eInvoiceEnabled: true },
    ...overrides,
  });

  const list = () => GET(new Request("http://localhost/api/invoices"));
  const listQuery = (query: string) =>
    GET(new Request(`http://localhost/api/invoices?${query}`));

  beforeEach(() => {
    mocks.memberFindFirst.mockResolvedValue({
      role: "admin",
      organization: {
        id: "org-1",
        company: { id: "company-1", lastInvoiceNumber: 1 },
      },
    });
    mocks.invoiceCount.mockResolvedValue(1);
  });

  it("marks an untouched draft as editable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([listRow()]);

    const response = await list();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.data[0].editable).toBe(true);
    expect(json.data[0].eInvoiceEnabled).toBe(true);
  });

  it("marks a dispatched invoice as not editable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ dispatchedAt: new Date("2026-12-01T00:00:00Z") }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].editable).toBe(false);
  });

  it("marks an archived invoice as not editable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ archives: [{ id: "a1" }] }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].editable).toBe(false);
  });

  it("marks a storno document as not editable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ documentType: "STORNO", status: "ISSUED" }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].editable).toBe(false);
  });

  it("marks the newest unsent draft as deletable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([listRow()]);

    const json = await (await list()).json();

    expect(json.data[0].deletable).toBe(true);
  });

  it("does not mark an older draft as deletable once a newer invoice exists", async () => {
    mocks.memberFindFirst.mockResolvedValue({
      role: "admin",
      organization: {
        id: "org-1",
        company: { id: "company-1", lastInvoiceNumber: 2 },
      },
    });
    mocks.invoiceFindMany.mockResolvedValue([listRow()]);

    const json = await (await list()).json();

    expect(json.data[0].editable).toBe(true);
    expect(json.data[0].deletable).toBe(false);
  });

  it("marks another user's last draft as deletable for an admin", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ createdByUserId: "user-2" }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].deletable).toBe(true);
  });

  it("does not mark a member's own draft of another user as deletable", async () => {
    mocks.memberFindFirst.mockResolvedValue({
      role: "member",
      organization: {
        id: "org-1",
        company: { id: "company-1", lastInvoiceNumber: 1 },
      },
    });
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ createdByUserId: "user-2" }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].deletable).toBe(false);
  });

  it("does not mark an archived or sent draft as deletable", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      listRow({ archives: [{ id: "a1" }] }),
      listRow({
        id: "inv-2",
        invoiceSentAt: new Date("2026-12-01T00:00:00Z"),
      }),
    ]);

    const json = await (await list()).json();

    expect(json.data[0].deletable).toBe(false);
    expect(json.data[1].deletable).toBe(false);
  });

  it("filters stornos by the refund state of their original invoice", async () => {
    mocks.invoiceFindMany.mockResolvedValue([]);

    const response = await listQuery("type=storno&status=refund-pending");

    expect(response.status).toBe(200);
    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { documentType: "STORNO" },
          {
            documentType: "STORNO",
            refundedAt: null,
            stornoOf: { is: { isPaid: true } },
          },
        ]),
      }),
    });

    await listQuery("type=storno&status=refunded");

    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { documentType: "STORNO", refundedAt: { not: null } },
        ]),
      }),
    });
  });

  it("filters invoices by payment status, including cancelled ones", async () => {
    mocks.invoiceFindMany.mockResolvedValue([]);

    await listQuery("type=invoice&status=cancelled");

    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { documentType: "INVOICE" },
          { status: "CANCELLED" },
        ]),
      }),
    });
  });

  it("bounds the invoice date by Berlin calendar days", async () => {
    mocks.invoiceFindMany.mockResolvedValue([]);

    const response = await listQuery("from=2026-12-01&to=2026-12-31");

    expect(response.status).toBe(200);
    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { createdAt: { gte: new Date("2026-11-30T23:00:00.000Z") } },
          { createdAt: { lte: new Date("2026-12-31T22:59:59.999Z") } },
        ]),
      }),
    });
  });

  it("filters dispatched and undispatched documents", async () => {
    mocks.invoiceFindMany.mockResolvedValue([]);

    await listQuery("dispatched=false");
    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([{ dispatchedAt: null }]),
      }),
    });

    await listQuery("dispatched=true");
    expect(mocks.invoiceCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        AND: expect.arrayContaining([{ dispatchedAt: { not: null } }]),
      }),
    });
  });

  it("refuses an unknown status filter", async () => {
    const response = await listQuery("status=bogus");

    expect(response.status).toBe(400);
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled();
  });
});
