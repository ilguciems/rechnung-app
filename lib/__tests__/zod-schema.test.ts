import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  invoiceSchema,
  invoiceSchemaFor,
  updateNameSchema,
} from "../zod-schema";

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

describe("invoiceSchema electronic address", () => {
  const addressError = (input: unknown) =>
    issueFor(invoiceSchema, input, "customerElectronicAddress");

  it("allows an empty address under the default e-mail scheme", () => {
    expect(invoiceSchema.safeParse(base).success).toBe(true);
    expect(
      invoiceSchema.safeParse({
        ...base,
        customerElectronicAddress: "",
        customerElectronicAddressScheme: "EM",
      }).success,
    ).toBe(true);
  });

  it("requires an address when a routing scheme is chosen", () => {
    expect(
      addressError({
        ...base,
        customerElectronicAddress: "",
        customerElectronicAddressScheme: "0204",
      }),
    ).toBe("Für das gewählte Schema wird eine elektronische Adresse benötigt");
    expect(
      addressError({
        ...base,
        customerElectronicAddress: "   ",
        customerElectronicAddressScheme: "0088",
      }),
    ).toBe("Für das gewählte Schema wird eine elektronische Adresse benötigt");
  });

  it("checks the shape of the address against the scheme", () => {
    expect(
      invoiceSchema.safeParse({
        ...base,
        customerElectronicAddress: "04011000-12345-34",
        customerElectronicAddressScheme: "0204",
      }).success,
    ).toBe(true);
    expect(
      addressError({
        ...base,
        customerElectronicAddress: "12345",
        customerElectronicAddressScheme: "0204",
      }),
    ).toBe("Ungültige Leitweg-ID (erwartet z. B. 04011000-12345-34)");

    expect(
      invoiceSchema.safeParse({
        ...base,
        customerElectronicAddress: "4012345000018",
        customerElectronicAddressScheme: "0088",
      }).success,
    ).toBe(true);
    expect(
      addressError({
        ...base,
        customerElectronicAddress: "04011000-12345-34",
        customerElectronicAddressScheme: "0088",
      }),
    ).toBe("Ungültige GLN (13 Ziffern erwartet)");

    expect(
      invoiceSchema.safeParse({
        ...base,
        customerElectronicAddress: "kunde@example.com",
        customerElectronicAddressScheme: "EM",
      }).success,
    ).toBe(true);
    expect(
      addressError({
        ...base,
        customerElectronicAddress: "04011000-12345-34",
        customerElectronicAddressScheme: "EM",
      }),
    ).toBe("Ungültige E-Mail-Adresse");
  });

  it("skips the check for a private customer", () => {
    expect(
      invoiceSchema.safeParse({
        ...base,
        customerIsBusiness: false,
        customerElectronicAddress: "",
        customerElectronicAddressScheme: "0204",
      }).success,
    ).toBe(true);
  });
});

describe("invoiceSchema reverse charge", () => {
  const vatIdError = (input: unknown) =>
    issueFor(invoiceSchema, input, "customerVatId");

  it("requires the buyer's VAT identifier under reverse charge", () => {
    expect(vatIdError({ ...base, taxTreatment: "REVERSE_CHARGE" })).toBe(
      "Für Reverse Charge wird die USt-IdNr. des Kunden benötigt",
    );
    expect(
      vatIdError({
        ...base,
        taxTreatment: "REVERSE_CHARGE",
        customerVatId: "  ",
      }),
    ).toBe("Für Reverse Charge wird die USt-IdNr. des Kunden benötigt");
  });

  it("accepts the reverse charge document with a VAT identifier", () => {
    expect(
      invoiceSchema.safeParse({
        ...base,
        taxTreatment: "REVERSE_CHARGE",
        customerVatId: "de123456789",
      }).success,
    ).toBe(true);
  });

  it("checks the shape of a VAT identifier on any invoice", () => {
    // Soft: two letters and a body of digits or capitals, no check digit.
    expect(
      invoiceSchema.safeParse({ ...base, customerVatId: "ATU12345678" })
        .success,
    ).toBe(true);
    expect(vatIdError({ ...base, customerVatId: "123456789" })).toBe(
      "Ungültige USt-IdNr. (erwartet z. B. DE123456789)",
    );
  });

  it("refuses reverse charge for a private customer", () => {
    expect(
      issueFor(
        invoiceSchema,
        {
          ...base,
          customerIsBusiness: false,
          taxTreatment: "REVERSE_CHARGE",
          customerVatId: "DE123456789",
        },
        "taxTreatment",
      ),
    ).toBe("Reverse Charge ist nur für Geschäftskunden möglich");
  });

  it("skips the VAT identifier check for a private customer", () => {
    expect(
      invoiceSchema.safeParse({
        ...base,
        customerIsBusiness: false,
        customerVatId: "keine",
      }).success,
    ).toBe(true);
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

describe("profile schemas", () => {
  it("accepts a current password shorter than the new-password rule", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "old-pw",
        newPassword: "Neues-passwort-1",
        confirmPassword: "Neues-passwort-1",
      }).success,
    ).toBe(true);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "",
        newPassword: "Neues-passwort-1",
        confirmPassword: "Neues-passwort-1",
      }).success,
    ).toBe(false);
  });

  it("trims the account name and rejects a one-character one", () => {
    expect(updateNameSchema.parse({ name: "  Erika Muster  " })).toEqual({
      name: "Erika Muster",
    });
    expect(updateNameSchema.safeParse({ name: " E " }).success).toBe(false);
  });
});
