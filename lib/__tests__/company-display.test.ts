import type { Company } from "@/lib/zod-schema";
import {
  diffCompanyPayload,
  formatCompanyFieldValue,
  maskIban,
} from "../company-display";

const t = (key: string) => key;

const company = {
  name: "Test GmbH",
  legalForm: "GMBH",
  country: "DE",
  isSubjectToVAT: true,
  firstTaxRate: 19,
  secondTaxRate: null,
  eInvoiceFormat: "BOTH",
  defaultCustomerIsBusiness: false,
  iban: "DE89 3704 0044 0532 0130 00",
  addressSupplement: "",
} as unknown as Company;

describe("company display helpers", () => {
  it("formats empty values, booleans, codes and rates", () => {
    expect(formatCompanyFieldValue("addressSupplement", null, t)).toBe(
      "view.emptyValue",
    );
    expect(formatCompanyFieldValue("isSubjectToVAT", false, t)).toBe("view.no");
    expect(formatCompanyFieldValue("country", "DE", t)).toBe("Deutschland");
    expect(formatCompanyFieldValue("legalForm", "GMBH", t)).toBe(
      "legalForms.GMBH",
    );
    expect(formatCompanyFieldValue("eInvoiceFormat", "BOTH", t)).toBe(
      "eInvoiceFormatBoth",
    );
    expect(formatCompanyFieldValue("defaultCustomerIsBusiness", false, t)).toBe(
      "eInvoiceDefaultCustomerTypePrivate",
    );
    expect(formatCompanyFieldValue("firstTaxRate", 19, t)).toBe("19 %");
  });

  it("masks the IBAN only when asked", () => {
    expect(maskIban("DE89 3704 0044 0532 0130 00")).toBe("DE89 **** **** 3000");
    expect(
      formatCompanyFieldValue("iban", company.iban, t, { maskIban: true }),
    ).toBe("DE89 **** **** 3000");
    expect(formatCompanyFieldValue("iban", company.iban, t)).toBe(company.iban);
  });

  it("diffs only fields whose stored value actually changes", () => {
    const changes = diffCompanyPayload(company, {
      name: "Test GmbH",
      firstTaxRate: 19,
      secondTaxRate: 19,
      eInvoiceFormat: "HYBRID",
      addressSupplement: null,
    });

    expect(changes).toEqual([
      { field: "secondTaxRate", from: null, to: 19 },
      { field: "eInvoiceFormat", from: "BOTH", to: "HYBRID" },
    ]);
  });
});
