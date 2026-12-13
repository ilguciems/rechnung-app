import { fireEvent } from "@testing-library/react";
import { renderWithIntl } from "@/tests/test-utils";
import { InvoicePreviewModal } from "../InvoicePreviewModal";

const preview = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  customerNumber: "K-1",
  customerName: "Ada Lovelace",
  customerStreet: "Hauptstraße",
  customerHouseNumber: "1",
  customerZipCode: "10115",
  customerCity: "Berlin",
  customerCountry: "DE",
  createdAt: "2026-02-01T10:00:00.000Z",
  status: "OPEN",
  documentType: "INVOICE",
  paidAtIssue: false,
  paymentMethod: null,
  stornoOf: null,
  items: [
    {
      id: "item-1",
      description: "Beratung",
      quantity: 2,
      unitCode: "HUR",
      unitPrice: 119,
      taxRate: 19,
    },
  ],
  companySnapshot: {
    name: "Muster",
    street: "Beispielweg",
    houseNumber: "7",
    zipCode: "10117",
    city: "Berlin",
    country: "DE",
    phone: "+4915123456789",
    email: "mail@example.com",
    iban: "DE02120300000000202051",
    bic: "BYLADEM1001",
    bank: "Musterbank",
    logoUrl: null,
    isSubjectToVAT: true,
    legalForm: "GMBH",
    steuernummer: null,
    ustId: "DE123456789",
    handelsregisternummer: "HRB 12345",
  },
};

describe("InvoicePreviewModal", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(preview), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("renders the invoice from the read-only endpoint", async () => {
    const { findAllByText, findByText, getByText } = renderWithIntl(
      <InvoicePreviewModal invoiceId="inv-1" onClose={vi.fn()} />,
    );

    expect(await findByText("Ada Lovelace")).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/invoices/inv-1");

    // Named legal forms are appended to the company name, like in the PDF.
    expect(getByText("Muster GmbH")).toBeInTheDocument();
    expect(getByText("Rechnung Nr. INV-2026-0001")).toBeInTheDocument();
    // Rendered twice: as a card for phones and as a table row for larger screens.
    expect(await findAllByText(/Beratung/)).toHaveLength(2);
    // The preview prints the same quantity as the document, unit included.
    expect(await findAllByText("2 Std.")).toHaveLength(2);
    expect(getByText("Zwischensumme (Netto)")).toBeInTheDocument();
    expect(getByText("200.00 €")).toBeInTheDocument();
    expect(getByText("Gesamtbetrag (Brutto)")).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    const { findByRole } = renderWithIntl(
      <InvoicePreviewModal invoiceId="inv-1" onClose={onClose} />,
    );

    fireEvent.keyDown(await findByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalled();
  });
});
