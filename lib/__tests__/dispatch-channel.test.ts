import { describe, expect, it } from "vitest";
import { resolveDispatchPlan } from "../dispatch-channel";

const invoice = (overrides: Record<string, unknown> = {}) => ({
  deliveryMethod: "EMAIL" as const,
  dispatchedAt: null,
  dispatchChannel: null,
  customerEmail: "kunde@example.com",
  ...overrides,
});

describe("resolveDispatchPlan", () => {
  it("uses email when it is planned and usable", () => {
    expect(resolveDispatchPlan(invoice(), { emailAvailable: true })).toEqual({
      channel: "EMAIL",
      dispatchesOnDownload: false,
    });
  });

  it("falls back to print when email is disabled or unconfigured", () => {
    expect(resolveDispatchPlan(invoice(), { emailAvailable: false })).toEqual({
      channel: "POST",
      dispatchesOnDownload: true,
    });
  });

  it("falls back to print when the customer has no email address", () => {
    expect(
      resolveDispatchPlan(invoice({ customerEmail: null }), {
        emailAvailable: true,
      }),
    ).toEqual({ channel: "POST", dispatchesOnDownload: true });
  });

  it("keeps a planned post invoice on print even when email works", () => {
    expect(
      resolveDispatchPlan(invoice({ deliveryMethod: "POST" }), {
        emailAvailable: true,
      }),
    ).toEqual({ channel: "POST", dispatchesOnDownload: true });
  });

  it("treats the recorded channel as history after dispatch", () => {
    expect(
      resolveDispatchPlan(
        invoice({
          dispatchedAt: new Date("2026-12-01T00:00:00Z"),
          dispatchChannel: "POST",
        }),
        { emailAvailable: true },
      ),
    ).toEqual({ channel: "POST", dispatchesOnDownload: false });
  });

  it("does not freeze a dispatched document again on download", () => {
    expect(
      resolveDispatchPlan(
        invoice({
          dispatchedAt: "2026-12-01T00:00:00Z",
          dispatchChannel: "EMAIL",
        }),
        { emailAvailable: false },
      ),
    ).toEqual({ channel: "EMAIL", dispatchesOnDownload: false });
  });
});
