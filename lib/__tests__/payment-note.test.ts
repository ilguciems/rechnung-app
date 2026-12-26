import { describe, expect, it } from "vitest";
import { getInvoicePaymentNote } from "../payment-note";

const note = (
  status: "OPEN" | "PAID" | "ISSUED" | "CANCELLED",
  paidAtIssue = false,
  paymentMethod: string | null = null,
) => getInvoicePaymentNote({ status, paidAtIssue, paymentMethod });

describe("getInvoicePaymentNote", () => {
  it("prints the payment term for an open invoice", () => {
    expect(note("OPEN")).toBe("Zahlungsziel: 30 Tage ab Rechnungsdatum");
  });

  it("prints the received-note when the invoice was paid at issuance", () => {
    expect(note("PAID", true, "Vorkasse")).toBe(
      "Betrag bereits dankend erhalten (Vorkasse).",
    );
  });

  it("omits the payment method when none is stored", () => {
    expect(note("PAID", true)).toBe("Betrag bereits dankend erhalten.");
  });

  it("keeps the payment term when the invoice was paid later", () => {
    expect(note("PAID", false, "Überweisung")).toBe(
      "Zahlungsziel: 30 Tage ab Rechnungsdatum",
    );
  });

  it("prints no wording for correction documents", () => {
    expect(note("ISSUED")).toBe("");
  });

  it("keeps the issued wording on an original cancelled later", () => {
    expect(note("CANCELLED")).toBe("Zahlungsziel: 30 Tage ab Rechnungsdatum");
    expect(note("CANCELLED", true, "Barzahlung")).toBe(
      "Betrag bereits dankend erhalten (Barzahlung).",
    );
  });
});
