import { berlinDayEnd, berlinDayStart } from "../berlin-date";

describe("berlinDayStart / berlinDayEnd", () => {
  it("bounds a winter day in Berlin (UTC+1)", () => {
    expect(berlinDayStart("2026-12-21").toISOString()).toBe(
      "2026-12-20T23:00:00.000Z",
    );
    expect(berlinDayEnd("2026-12-21").toISOString()).toBe(
      "2026-12-21T22:59:59.999Z",
    );
  });

  it("bounds a summer day in Berlin (UTC+2)", () => {
    expect(berlinDayStart("2026-07-01").toISOString()).toBe(
      "2026-06-30T22:00:00.000Z",
    );
    expect(berlinDayEnd("2026-07-01").toISOString()).toBe(
      "2026-07-01T21:59:59.999Z",
    );
  });

  it("handles the 23-hour spring DST day and the 25-hour autumn day", () => {
    // 2026-03-29 02:00 CET → 03:00 CEST
    expect(berlinDayStart("2026-03-29").toISOString()).toBe(
      "2026-03-28T23:00:00.000Z",
    );
    expect(berlinDayEnd("2026-03-29").toISOString()).toBe(
      "2026-03-29T21:59:59.999Z",
    );

    // 2026-10-25 03:00 CEST → 02:00 CET
    expect(berlinDayStart("2026-10-25").toISOString()).toBe(
      "2026-10-24T22:00:00.000Z",
    );
    expect(berlinDayEnd("2026-10-25").toISOString()).toBe(
      "2026-10-25T22:59:59.999Z",
    );
  });

  it("ends the year at the start of the next one", () => {
    expect(berlinDayEnd("2026-12-31").getTime()).toBe(
      berlinDayStart("2027-01-01").getTime() - 1,
    );
  });
});
