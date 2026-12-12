import { type CustomerAddress, customerKey } from "../customer-key";

const base: CustomerAddress = {
  name: "Max Mustermann",
  street: "Hauptstr.",
  houseNumber: "5",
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
    expect(customerKey(base)).toBe("3c617fbce9476087fc11d2e70d63cf66");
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

  it("separates customers that differ in contact details", () => {
    const withContact = {
      ...base,
      email: "max@example.com",
      phone: "+491701234567",
    };

    expect(customerKey(withContact)).toBe("bc99e8f2a96bd1c5ab2d5f0b4d220453");
    expect(customerKey(withContact)).not.toBe(customerKey(base));
  });
});
