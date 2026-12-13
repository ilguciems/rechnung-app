import { describe, expect, it } from "vitest";
import { invoiceSchema, invoiceSchemaFor } from "../zod-schema";

const base = {
  customerName: "Max Mustermann",
  customerStreet: "Teststrasse",
  customerHouseNumber: "1",
  customerCity: "Berlin",
  customerZipCode: "10115",
  customerCountry: "DE",
  items: [{ description: "Beratung", quantity: 1, unitPrice: 100 }],
};

const issueFor = (
  schema: typeof invoiceSchema,
  input: unknown,
  field: string,
) => {
  const result = schema.safeParse(input);

  return result.success
    ? null
    : (result.error.issues.find((issue) => issue.path[0] === field)?.message ??
        null);
};

const paymentMethodError = (input: unknown) =>
  issueFor(invoiceSchema, input, "paymentMethod");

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

describe("invoiceSchema service date", () => {
  it("accepts an ISO date and an empty field", () => {
    expect(
      invoiceSchema.safeParse({ ...base, serviceDate: "2025-12-28" }).success,
    ).toBe(true);
    expect(invoiceSchema.safeParse({ ...base, serviceDate: "" }).success).toBe(
      true,
    );
    expect(invoiceSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a date a native date input would never produce", () => {
    expect(
      issueFor(
        invoiceSchema,
        { ...base, serviceDate: "28.12.2025" },
        "serviceDate",
      ),
    ).toBe("Ungültiges Leistungsdatum");
  });
});

describe("invoiceSchemaFor", () => {
  const byEmail = invoiceSchemaFor(true, "E-Mail ist erforderlich");
  it("requires the customer email when the invoice goes out by email", () => {
    expect(issueFor(byEmail, base, "customerEmail")).toBe(
      "E-Mail ist erforderlich",
    );
    // The form submits an empty input as an empty string, not as "missing".
    expect(
      issueFor(byEmail, { ...base, customerEmail: "" }, "customerEmail"),
    ).toBe("E-Mail ist erforderlich");
    expect(
      byEmail.safeParse({ ...base, customerEmail: "kunde@example.com" })
        .success,
    ).toBe(true);
  });

  it("leaves the email optional when the invoice is posted", () => {
    const byPost = invoiceSchemaFor(false, "E-Mail ist erforderlich");

    expect(byPost.safeParse(base).success).toBe(true);
    expect(byPost.safeParse({ ...base, customerEmail: "" }).success).toBe(true);
  });

  it("keeps the rest of the invoice rules", () => {
    expect(
      issueFor(byEmail, { ...base, paidAtIssue: true }, "paymentMethod"),
    ).toBe("Zahlungsart ist erforderlich");
  });
});
