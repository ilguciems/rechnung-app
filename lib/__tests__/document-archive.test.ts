import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma-client", () => ({ prisma: {} }));

const { sha256 } = await import("../document-archive");

describe("sha256", () => {
  it("returns the hex digest of the given bytes", () => {
    // Known vector: sha256("abc")
    const bytes = new TextEncoder().encode("abc");

    expect(sha256(bytes)).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("changes when a single byte changes", () => {
    const first = sha256(new Uint8Array([1, 2, 3]));
    const second = sha256(new Uint8Array([1, 2, 4]));

    expect(first).not.toBe(second);
  });
});
