import { describe, expect, it } from "vitest";
import { effectiveServiceDate } from "../pdf/service-date";

const invoice = (overrides: Record<string, unknown> = {}) => ({
  createdAt: new Date("2026-01-02T09:00:00Z"),
  serviceDate: null,
  stornoOf: null,
  ...overrides,
});

describe("effectiveServiceDate", () => {
  it("prints the date the form recorded", () => {
    expect(
      effectiveServiceDate(
        invoice({ serviceDate: new Date("2025-12-28T00:00:00Z") }) as never,
      ),
    ).toEqual(new Date("2025-12-28T00:00:00Z"));
  });

  it("falls back to the invoice date on an empty field", () => {
    expect(effectiveServiceDate(invoice() as never)).toEqual(
      new Date("2026-01-02T09:00:00Z"),
    );
  });

  it("falls back to the reversed invoice, not to the storno's own date", () => {
    const storno = invoice({
      createdAt: new Date("2026-02-10T09:00:00Z"),
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: new Date("2026-01-02T09:00:00Z"),
      },
    });

    expect(effectiveServiceDate(storno as never)).toEqual(
      new Date("2026-01-02T09:00:00Z"),
    );
  });

  it("keeps an explicit date on a storno", () => {
    const storno = invoice({
      createdAt: new Date("2026-02-10T09:00:00Z"),
      serviceDate: new Date("2025-12-28T00:00:00Z"),
      stornoOf: {
        invoiceNumber: "INV-2026-0001",
        createdAt: new Date("2026-01-02T09:00:00Z"),
      },
    });

    expect(effectiveServiceDate(storno as never)).toEqual(
      new Date("2025-12-28T00:00:00Z"),
    );
  });
});
