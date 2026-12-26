import { beforeEach, describe, expect, it, vi } from "vitest";

// next/navigation's redirect throws to stop rendering; the mock has to do the
// same, otherwise the page would continue after the redirect like in production
// it never does.
const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("@/app/components", () => ({
  StatisticsSection: () => null,
}));

const { default: StatisticsPage } = await import("../page");

beforeEach(() => {
  mocks.getAuthData.mockReset();
  mocks.redirect.mockClear();
});

describe("StatisticsPage", () => {
  it("sends a signed-out visitor to sign-in", async () => {
    mocks.getAuthData.mockResolvedValue(null);

    await expect(StatisticsPage()).rejects.toThrow("NEXT_REDIRECT:/sign-in");
  });

  it("sends members back to the dashboard", async () => {
    mocks.getAuthData.mockResolvedValue({
      user: { id: "user-1" },
      org: { role: "member" },
    });

    await expect(StatisticsPage()).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("renders the statistics for organization admins", async () => {
    mocks.getAuthData.mockResolvedValue({
      user: { id: "user-1" },
      org: { role: "admin" },
    });

    await StatisticsPage();

    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
