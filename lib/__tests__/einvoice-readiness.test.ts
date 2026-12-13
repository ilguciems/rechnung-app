import { describe, expect, it } from "vitest";
import { eInvoiceReadiness } from "../einvoice/readiness";

const seller = (overrides: Record<string, unknown> = {}) => ({
  ustId: "DE123456789",
  steuernummer: null,
  contactPoint: "Buchhaltung",
  phone: "+49 179 0000000",
  email: "beispiel@example.com",
  ...overrides,
});

describe("eInvoiceReadiness", () => {
  it("is ready with a VAT ID and the contact group", () => {
    expect(eInvoiceReadiness(seller())).toEqual({ ready: true, missing: [] });
  });

  it("accepts a tax number instead of a VAT ID", () => {
    const readiness = eInvoiceReadiness(
      seller({ ustId: null, steuernummer: "123/123/123" }),
    );

    expect(readiness.ready).toBe(true);
  });

  it("names everything XRechnung asks for and the seller lacks", () => {
    const readiness = eInvoiceReadiness({
      ustId: "  ",
      steuernummer: null,
      contactPoint: null,
      phone: "",
      email: undefined,
    });

    expect(readiness.ready).toBe(false);
    expect(readiness.missing).toEqual([
      "taxIdentifier",
      "contactPoint",
      "phone",
      "email",
    ]);
  });
});
