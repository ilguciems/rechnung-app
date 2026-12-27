import { HttpResponse, http } from "msw";
import { ROUTES } from "@/lib/api-routes";
import type { Company } from "@/lib/zod-schema";

export const togglePaidSpy = vi.fn();

const sessionPayload = {
  session: {
    id: "123",
    expires: "2123-01-01T00:00:00.000Z",
    token: "123",
  },
  user: {
    id: "123",
    name: "John Doe",
    email: "iD2Hc@example.com",
    role: "user",
  },
};

const membershipMyPayload = {
  role: "admin",
  id: "123",
  name: "Test Company",
};

const customers = [
  {
    id: "1",
    customerName: "Peter Fischer",
    customerStreet: "Fischerstraße",
    customerHouseNumber: "10",
    customerAddressSupplement: "Aufgang B",
    customerZipCode: "98765",
    customerCity: "Vienna",
    customerCountry: "AT",
    customerNumber: "KND-123",
  },
  {
    id: "2",
    customerName: "Petra Fischmann",
    customerStreet: "Schmidtstraße",
    customerHouseNumber: "20",
    customerAddressSupplement: null,
    customerZipCode: "54321",
    customerCity: "Hamburg",
    customerCountry: "DE",
    customerNumber: "KND-124",
  },
];

const products = [
  {
    id: "1",
    description: "Hardware",
    unitPrice: 100,
    taxRate: 7,
  },
  {
    id: "2",
    description: "Software",
    unitPrice: 50,
    taxRate: 19,
  },
];

const companyPayload = {
  name: "Test Company",
  legalForm: "GMBH",
  street: "Teststraße",
  houseNumber: "1",
  addressSupplement: null,
  zipCode: "12345",
  city: "Test City",
  country: "DE",
  phone: "+49123456789",
  email: "OZ2m0@example.com",
  iban: "DE12345678901234567890",
  bic: "BIC123456789",
  vatId: "DE123456789",
  isSubjectToVAT: true,
  firstTaxRate: 19,
  secondTaxRate: 7,
};

const invoicePayload = {
  data: [
    {
      id: "1",
      invoiceNumber: "INV-123",
      customerNumber: "KND-123",
      customerName: "John Doe",
      createdAt: "2022-01-01T00:00:00.000Z",
      isPaid: false,
      status: "OPEN",
      documentType: "INVOICE",
      paidAtIssue: false,
      refundedAt: null,
      stornoOf: null,
      stornos: [],
      dispatchedAt: null,
      dispatchChannel: null,
      eInvoiceEnabled: false,
      editable: true,
      deletable: false,
      items: [{ quantity: 1, unitPrice: 100 }],
    },
  ],
  page: 1,
  pageSize: 5,
  total: 1,
  totalPages: 1,
};

export const handlers = [
  http.get("/api/auth/get-session", () => HttpResponse.json(sessionPayload)),
  http.get(ROUTES.ORGANIZATION_MEMBERSHIP_MY, () =>
    HttpResponse.json(membershipMyPayload),
  ),
  http.get(ROUTES.COMPANY, () => {
    return HttpResponse.json(companyPayload);
  }),

  http.post(ROUTES.COMPANY, () => HttpResponse.json(companyPayload)),

  http.patch(ROUTES.COMPANY, async ({ request }) => {
    const body = (await request.json()) as Company;
    return HttpResponse.json({ ...body, id: "1" });
  }),

  // === Autocomplete for customers ===
  http.get("/api/customers/search", ({ request }) => {
    const url = new URL(request.url);
    const type = url.searchParams.get("type");
    const q = url.searchParams.get("search")?.toLowerCase() ?? "";

    // Missing type
    if (!type) {
      return HttpResponse.json(
        { error: "Missing search type" },
        { status: 400 },
      );
    }

    // Customers
    if (type === "customers") {
      const filtered = q
        ? customers.filter((c) => c.customerName.toLowerCase().includes(q))
        : customers;

      return HttpResponse.json(filtered.slice(0, 10));
    }

    // Products
    if (type === "products") {
      const filtered = q
        ? products.filter((p) => p.description.toLowerCase().includes(q))
        : products;

      return HttpResponse.json(filtered.slice(0, 10));
    }

    return HttpResponse.json({ error: "Invalid search type" }, { status: 400 });
  }),

  http.get(ROUTES.INVOICE("1"), () =>
    HttpResponse.json({
      id: "1",
      invoiceNumber: "INV-123",
      customerNumber: "KND-123",
      customerName: "John Doe",
      customerStreet: "Teststraße",
      customerHouseNumber: "1",
      customerAddressSupplement: null,
      customerZipCode: "12345",
      customerCity: "Test City",
      customerCountry: "DE",
      customerEmail: "john@example.com",
      customerPhone: null,
      customerIsBusiness: true,
      customerElectronicAddress: null,
      customerElectronicAddressScheme: null,
      buyerReference: null,
      createdAt: "2022-01-01T00:00:00.000Z",
      serviceDate: null,
      status: "OPEN",
      documentType: "INVOICE",
      deliveryMethod: "POST",
      paidAtIssue: false,
      paymentMethod: null,
      stornoOf: null,
      items: [
        {
          id: "item-1",
          description: "Beratung",
          quantity: 1,
          unitCode: "C62",
          unitPrice: 100,
          taxRate: null,
        },
      ],
      companySnapshot: null,
    }),
  ),

  http.put(ROUTES.INVOICE("1"), async ({ request }) => {
    const body = await request.json();
    return HttpResponse.json({ id: "1", items: [], ...(body as object) });
  }),

  http.get(/\/api\/invoices.*/, () => {
    return HttpResponse.json(invoicePayload);
  }),

  http.post(ROUTES.INVOICE_PDF("1"), () =>
    HttpResponse.text("PDF-BINARY-DUMMY"),
  ),

  http.post(ROUTES.INVOICES, () => HttpResponse.json({ id: "1" })),

  http.delete("/api/invoices/last", () =>
    HttpResponse.json({ success: true, deletedId: "1" }),
  ),

  http.patch("/api/invoices/:id", async ({ request, params }) => {
    const { id } = params;
    togglePaidSpy({ id, request: request.clone() });

    return HttpResponse.json(
      { id, isPaid: true, status: "PAID" },
      { status: 200 },
    );
  }),

  http.get(ROUTES.ORGANIZATION_MAIL_STATUS, () =>
    HttpResponse.json({
      canSendEmail: false,
      isEnabled: false,
      hasKeys: false,
      undispatchedEmailInvoices: 0,
    }),
  ),

  http.get(ROUTES.DASHBOARD, () =>
    HttpResponse.json({
      summary: {
        openAmount: 0,
        openCount: 0,
        overdueAmount: 0,
        overdueCount: 0,
        draftCount: 0,
        refundPendingAmount: 0,
        refundPendingCount: 0,
      },
      overdue: [],
      recent: [],
    }),
  ),

  http.all(/\/api\/.*/, ({ request }) => {
    console.warn("Unhandled request:", request.url);
    return HttpResponse.json(
      { error: "Unhandled MSW request" },
      { status: 500 },
    );
  }),
];
