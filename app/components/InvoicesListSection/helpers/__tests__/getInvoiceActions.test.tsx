import { describe, expect, it, vi } from "vitest";
import { getInvoiceActions, type Invoice } from "../getInvoiceActions";

const storno = (overrides: Partial<Invoice> = {}): Invoice => ({
  id: "sto-1",
  invoiceNumber: "STO-2026-0001",
  customerName: "Ada Lovelace",
  total: -119,
  createdAt: "2026-02-01T10:00:00.000Z",
  items: [],
  status: "ISSUED",
  documentType: "STORNO",
  paidAtIssue: false,
  refundedAt: null,
  stornoOf: { id: "inv-1", invoiceNumber: "INV-2026-0001", isPaid: true },
  stornos: [],
  customerNumber: "KND-1",
  overduePaymentLevel: null,
  customerEmail: "ada@example.com",
  lastSentAt: null,
  invoiceSentAt: null,
  dispatchedAt: null,
  dispatchChannel: null,
  lastReminderLevel: 0,
  firstReminderSentAt: null,
  secondReminderSentAt: null,
  thirdReminderSentAt: null,
  deliveryMethod: "EMAIL",
  eInvoiceEnabled: false,
  editable: false,
  deletable: false,
  ...overrides,
});

const actionIds = (invoice: Invoice) =>
  getInvoiceActions({
    inv: invoice,
    downloadInvoice: vi.fn(),
    downloadXml: vi.fn(),
    downloadReminder: vi.fn(),
    setEmailModalConfig: vi.fn(),
    onPreview: vi.fn(),
    onEditDraft: vi.fn(),
    onDeleteInvoice: vi.fn(),
    onDispatchPost: vi.fn(),
    onCreateStorno: vi.fn(),
    onSetRefund: vi.fn(),
    togglePaid: { mutate: vi.fn() },
    canSendEmail: true,
    t: (key: string) => key,
  }).map((action) => action.id);

describe("getInvoiceActions for a storno", () => {
  it("offers email and print dispatch while the document is undispatched", () => {
    const ids = actionIds(storno());
    expect(ids).toContain("sto-1-email");
    expect(ids).toContain("sto-1-dispatch-post");
  });

  it("needs an address for the email action but not for print", () => {
    const ids = actionIds(storno({ customerEmail: "" }));
    expect(ids).not.toContain("sto-1-email");
    expect(ids).toContain("sto-1-dispatch-post");
  });

  it("drops both dispatch actions once the document left the house", () => {
    const ids = actionIds(storno({ dispatchedAt: "2026-02-02T10:00:00.000Z" }));
    expect(ids).not.toContain("sto-1-email");
    expect(ids).not.toContain("sto-1-dispatch-post");
  });
});
