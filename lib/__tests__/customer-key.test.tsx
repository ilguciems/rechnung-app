import { type CustomerAddress, customerKey } from "../customer-key";

const base: CustomerAddress = {
  name: "Max Mustermann",
  street: "Hauptstr.",
  houseNumber: "5",
  addressSupplement: null,
  zipCode: "12345",
  city: "Koeln",
  country: "DE",
  email: null,
  phone: null,
};

describe("customerKey", () => {
  // The expected values were produced by the SQL in
  // prisma/migrations/20261212180000_country_as_iso_code; a mismatch means the
  // backfill and the runtime would no longer identify the same customers.
  it("matches the hash the backfill migration computes in SQL", () => {
    expect(customerKey(base)).toBe("bec79f39a710297c899b636e6c98ae7c");
  });

  it("ignores case and surrounding or repeated whitespace", () => {
    expect(
      customerKey({
        ...base,
        name: "  max   MUSTERMANN ",
        street: "hauptstr.",
        city: "koeln",
        country: "de",
      }),
    ).toBe(customerKey(base));
  });

  it("treats missing contact details and empty strings the same", () => {
    expect(customerKey({ ...base, email: "", phone: undefined })).toBe(
      customerKey(base),
    );
  });

  it("separates customers that differ only in the address supplement", () => {
    expect(customerKey({ ...base, addressSupplement: "Hinterhaus 2" })).toBe(
      "070f7e8345c7a2cc66d1371d415186fb",
    );
    expect(customerKey({ ...base, addressSupplement: null })).toBe(
      customerKey(base),
    );
  });

  it("separates customers that differ in contact details", () => {
    const withContact = {
      ...base,
      email: "max@example.com",
      phone: "+491701234567",
    };

    expect(customerKey(withContact)).toBe("61b49f3bf53ab1a97f2966d2e99bc0e9");
    expect(customerKey(withContact)).not.toBe(customerKey(base));
  });
});
