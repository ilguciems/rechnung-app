import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "../format-date";

describe("formatDate", () => {
  it("pads single-digit days and months", () => {
    expect(formatDate(new Date("2026-10-01T12:00:00Z"))).toBe("01.10.2026");
    expect(formatDate(new Date("2026-01-05T12:00:00Z"))).toBe("05.01.2026");
  });

  it("keeps two-digit days as they are", () => {
    expect(formatDate(new Date("2026-12-24T12:00:00Z"))).toBe("24.12.2026");
  });

  it("renders in Berlin time, not in the server time zone", () => {
    // 23:30 UTC on 31.12 is already January in Berlin.
    expect(formatDate(new Date("2026-12-31T23:30:00Z"))).toBe("01.01.2027");
  });
});

describe("formatDateTime", () => {
  it("pads the date and formats the time", () => {
    expect(formatDateTime(new Date("2026-03-04T09:05:07Z"))).toBe(
      "04.03.2026, 10:05:07",
    );
  });
});
