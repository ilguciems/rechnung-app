import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  findCountry,
  getCountryName,
  isCountryCode,
  matchesCountry,
} from "../countries";

describe("COUNTRIES", () => {
  it("covers every ISO 3166-1 alpha-2 code", () => {
    expect(COUNTRIES).toHaveLength(250);

    for (const country of COUNTRIES) {
      expect(country.code).toMatch(/^[A-Z]{2}$/);
      // A code ICU cannot name is a typo, not a country.
      expect(country.name).not.toBe(country.code);
    }
  });

  it("lists Germany first and the rest alphabetically", () => {
    expect(COUNTRIES[0].code).toBe("DE");

    const names = COUNTRIES.slice(1).map((country) => country.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "de"));

    expect(names).toEqual(sorted);
  });

  it("names countries in German", () => {
    expect(getCountryName("DE")).toBe("Deutschland");
    expect(getCountryName("AT")).toBe("Österreich");
    expect(getCountryName("CH")).toBe("Schweiz");
    expect(getCountryName("GB")).toBe("Vereinigtes Königreich");
  });

  it("falls back to the code for anything ICU cannot name", () => {
    expect(getCountryName("XX")).toBe("XX");
    expect(getCountryName("not a code")).toBe("not a code");
  });
});

describe("isCountryCode", () => {
  it("accepts the codes we offer", () => {
    expect(isCountryCode("DE")).toBe(true);
    expect(isCountryCode("XK")).toBe(true);
  });

  it("rejects names, lowercase and unknown codes", () => {
    expect(isCountryCode("Deutschland")).toBe(false);
    expect(isCountryCode("de")).toBe(false);
    expect(isCountryCode("XX")).toBe(false);
    expect(isCountryCode("")).toBe(false);
  });
});

describe("findCountry", () => {
  it("resolves a code in either case", () => {
    expect(findCountry("DE")?.code).toBe(DEFAULT_COUNTRY);
    expect(findCountry("de")?.code).toBe(DEFAULT_COUNTRY);
  });

  it("resolves the German name, with or without umlauts", () => {
    expect(findCountry("Österreich")?.code).toBe("AT");
    expect(findCountry("osterreich")?.code).toBe("AT");
    expect(findCountry("Schweiz")?.code).toBe("CH");
  });

  it("returns nothing for a partial or unknown name", () => {
    expect(findCountry("Öste")).toBeUndefined();
    expect(findCountry("Austria")).toBeUndefined();
    expect(findCountry("")).toBeUndefined();
  });
});

describe("matchesCountry", () => {
  const austria = { code: "AT", name: "Österreich" };

  it("matches on the name, ignoring case and diacritics", () => {
    expect(matchesCountry(austria, "öster")).toBe(true);
    expect(matchesCountry(austria, "OSTER")).toBe(true);
  });

  it("matches on the code prefix", () => {
    expect(matchesCountry(austria, "at")).toBe(true);
  });

  it("does not match a code in the middle of the name", () => {
    expect(matchesCountry(austria, "reich")).toBe(true);
    expect(matchesCountry({ code: "DE", name: "Deutschland" }, "land")).toBe(
      true,
    );
    expect(matchesCountry({ code: "DE", name: "Deutschland" }, "at")).toBe(
      false,
    );
  });

  it("shows everything for an empty query", () => {
    expect(matchesCountry(austria, "")).toBe(true);
  });
});
