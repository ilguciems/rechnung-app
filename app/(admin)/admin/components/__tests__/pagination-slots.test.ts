import { dotts, getPaginationSlots } from "../pagination-slots";

const slotsFor = (page: number, totalPages: number) =>
  getPaginationSlots(page, totalPages).map((slot) =>
    slot === dotts ? "…" : String(slot),
  );

describe("getPaginationSlots", () => {
  it("shows every page without an ellipsis up to seven pages", () => {
    expect(slotsFor(1, 7)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(slotsFor(4, 6)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("keeps the slot count constant, so the centred row cannot shift", () => {
    for (const totalPages of [8, 9, 20, 137]) {
      const lengths = new Set(
        Array.from(
          { length: totalPages },
          (_, index) => getPaginationSlots(index + 1, totalPages).length,
        ),
      );

      expect([...lengths]).toEqual([7]);
    }
  });

  it("always contains the current page and never hides a single page behind dots", () => {
    for (const totalPages of [8, 9, 20, 137]) {
      for (let page = 1; page <= totalPages; page++) {
        const slots = getPaginationSlots(page, totalPages);

        expect(slots).toContain(page);

        for (let i = 1; i < slots.length - 1; i++) {
          if (slots[i] !== dotts) continue;

          const before = slots[i - 1] as number;
          const after = slots[i + 1] as number;

          // Two dots with a difference of 2 would hide exactly one page.
          expect(after - before).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("keeps the current page in the middle while paging through the middle", () => {
    expect(slotsFor(10, 20)).toEqual(["1", "…", "9", "10", "11", "…", "20"]);
  });

  it("reaches both ends without a second ellipsis", () => {
    expect(slotsFor(1, 20)).toEqual(["1", "2", "3", "4", "5", "…", "20"]);
    expect(slotsFor(20, 20)).toEqual(["1", "…", "16", "17", "18", "19", "20"]);
  });
});
