import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { server } from "./tests/mocks/server";

// The real client starts better-auth's session atom: a 1s unmount cleanup
// calls `window.removeEventListener` after jsdom may already be torn down,
// which surfaces as an unhandled error in CI. Unit tests mock auth anyway;
// the e2e suite covers the real client against a running server.
vi.mock("@/lib/auth-client", () => {
  const data = {
    session: {
      id: "123",
      expires: "2123-01-01T00:00:00.000Z",
      token: "123",
    },
    user: {
      id: "123",
      name: "John Doe",
      email: "iD2Hc@example.com",
      role: "user",
    },
  };

  return {
    useSession: () => ({ data, isPending: false, error: null }),
    signIn: { email: vi.fn(), social: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    sendVerificationEmail: vi.fn(),
    changePassword: vi.fn(),
    changeEmail: vi.fn(),
    updateUser: vi.fn(),
    admin: {
      listUsers: vi.fn(),
      setRole: vi.fn(),
      banUser: vi.fn(),
      unbanUser: vi.fn(),
    },
  };
});

Element.prototype.scrollIntoView = vi.fn();
window.scrollTo = vi.fn();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
afterAll(() => server.close());
