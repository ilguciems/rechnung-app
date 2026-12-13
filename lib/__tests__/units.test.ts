import { describe, expect, it } from "vitest";
import {
  DEFAULT_UNIT_CODE,
  isUnitCode,
  UNIT_CODES,
  unitShortLabel,
} from "../units";

describe("units", () => {
  it("defaults to the code every validator knows", () => {
    expect(DEFAULT_UNIT_CODE).toBe("C62");
    expect(UNIT_CODES).toContain(DEFAULT_UNIT_CODE);
  });

  it("prints the abbreviation of a chosen unit", () => {
    expect(unitShortLabel("HUR")).toBe("Std.");
    expect(unitShortLabel("DAY")).toBe("Tag");
    expect(unitShortLabel("LS")).toBe("Psch.");
    expect(unitShortLabel("C62")).toBe("Stk.");
  });

  it("prints a bare number for a position without a unit", () => {
    expect(unitShortLabel(null)).toBeUndefined();
    expect(unitShortLabel(undefined)).toBeUndefined();
    expect(unitShortLabel("")).toBeUndefined();
  });

  it("recognises only the codes the form offers", () => {
    expect(isUnitCode("HUR")).toBe(true);
    expect(isUnitCode("PCS")).toBe(false);
    expect(isUnitCode(null)).toBe(false);
  });
});
