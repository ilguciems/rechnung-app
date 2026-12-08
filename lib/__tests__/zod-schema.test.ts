import { describe, expect, it } from "vitest";
import { invoiceSchema } from "../zod-schema";

const base = {
  customerName: "Max Mustermann",
  customerStreet: "Teststrasse",
  customerHouseNumber: "1",
  customerCity: "Berlin",
  customerZipCode: "10115",
  customerCountry: "Deutschland",
  items: [{ description: "Beratung", quantity: 1, unitPrice: 100 }],
};

const paymentMethodError = (input: unknown) => {
  const result = invoiceSchema.safeParse(input);

  return result.success
    ? null
    : (result.error.issues.find((issue) => issue.path[0] === "paymentMethod")
        ?.message ?? null);
};

describe("invoiceSchema payment method", () => {
  it("requires a payment method when the invoice is paid at issuance", () => {
    expect(paymentMethodError({ ...base, paidAtIssue: true })).toBe(
      "Zahlungsart ist erforderlich",
    );
    expect(
      paymentMethodError({ ...base, paidAtIssue: true, paymentMethod: "   " }),
    ).toBe("Zahlungsart ist erforderlich");
  });

  it("accepts a chosen payment method", () => {
    expect(
      invoiceSchema.safeParse({
        ...base,
        paidAtIssue: true,
        paymentMethod: "Vorkasse",
      }).success,
    ).toBe(true);
  });

  it("leaves the payment method optional for an invoice on account", () => {
    expect(
      invoiceSchema.safeParse({ ...base, paidAtIssue: false }).success,
    ).toBe(true);
    expect(invoiceSchema.safeParse(base).success).toBe(true);
  });
});
