import { describe, expect, it } from "vitest";
import {
  checkStornoQuantities,
  formatStornoNumber,
  remainingQuantity,
} from "../storno";

describe("formatStornoNumber", () => {
  it("pads the counter to four digits", () => {
    expect(formatStornoNumber(2026, 7)).toBe("STO-2026-0007");
    expect(formatStornoNumber(2026, 1234)).toBe("STO-2026-1234");
  });
});

describe("remainingQuantity", () => {
  it("returns the original quantity when nothing was stornoed", () => {
    expect(remainingQuantity(3, [])).toBe(3);
  });

  it("subtracts already stornoed quantities", () => {
    expect(remainingQuantity(3, [-1, -1])).toBe(1);
  });

  it("returns zero when everything was reversed", () => {
    expect(remainingQuantity(2, [-2])).toBe(0);
  });
});

describe("checkStornoQuantities", () => {
  const originalItems = [
    { id: "a", quantity: 3 },
    { id: "b", quantity: 1 },
  ];

  it("accepts a valid partial reversal", () => {
    expect(
      checkStornoQuantities({
        requested: [{ itemId: "a", quantity: 2 }],
        originalItems,
        stornoedByItem: new Map(),
      }),
    ).toEqual({ ok: true });
  });

  it("rejects an empty request", () => {
    expect(
      checkStornoQuantities({
        requested: [],
        originalItems,
        stornoedByItem: new Map(),
      }),
    ).toEqual({ ok: false, reason: "EMPTY" });
  });

  it("rejects items that are not part of the invoice", () => {
    expect(
      checkStornoQuantities({
        requested: [{ itemId: "x", quantity: 1 }],
        originalItems,
        stornoedByItem: new Map(),
      }),
    ).toEqual({ ok: false, reason: "UNKNOWN_ITEM", itemId: "x" });
  });

  it.each([0, -1, 1.5])("rejects the quantity %s", (quantity) => {
    expect(
      checkStornoQuantities({
        requested: [{ itemId: "a", quantity }],
        originalItems,
        stornoedByItem: new Map(),
      }),
    ).toEqual({ ok: false, reason: "INVALID_QUANTITY", itemId: "a" });
  });

  it("rejects more than the remaining quantity", () => {
    expect(
      checkStornoQuantities({
        requested: [{ itemId: "a", quantity: 2 }],
        originalItems,
        stornoedByItem: new Map([["a", [-2]]]),
      }),
    ).toEqual({ ok: false, reason: "EXCEEDS_REMAINING", itemId: "a" });
  });

  it("accepts exactly the remaining quantity", () => {
    expect(
      checkStornoQuantities({
        requested: [{ itemId: "a", quantity: 1 }],
        originalItems,
        stornoedByItem: new Map([["a", [-2]]]),
      }),
    ).toEqual({ ok: true });
  });
});
