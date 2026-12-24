import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithIntl } from "@/tests/test-utils";
import SignInForm from "../SignInForm";

const mocks = vi.hoisted(() => ({
  email: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@teispace/next-themes", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock("@/hooks", () => ({
  useAuth: () => ({ session: null }),
}));
vi.mock("@/lib/auth-client", () => ({
  signIn: { email: mocks.email },
}));

describe("SignInForm", () => {
  it("blocks inputs and secondary links while signing in", async () => {
    mocks.email.mockImplementation(
      (_data: unknown, options?: { onRequest?: () => void }): Promise<void> => {
        options?.onRequest?.();
        return new Promise<void>(() => {});
      },
    );

    renderWithIntl(<SignInForm />);

    fireEvent.change(screen.getByLabelText("E-Mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "E2e-passwort-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Einloggen" }));

    await waitFor(() => expect(mocks.email).toHaveBeenCalled());

    expect(screen.getByLabelText("E-Mail")).toBeDisabled();
    expect(screen.getByLabelText("Passwort")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Einloggen" })).toBeDisabled();

    for (const name of [
      "Ich habe kein Konto",
      "Ich habe mein Passwort vergessen",
    ]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("aria-disabled", "true");
      expect(link).toHaveAttribute("tabindex", "-1");
    }
  });
});
