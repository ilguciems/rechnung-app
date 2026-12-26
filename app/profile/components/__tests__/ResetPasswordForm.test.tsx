import { fireEvent, screen, waitFor } from "@testing-library/react";
import { toast } from "react-hot-toast";
import { renderWithIntl } from "@/tests/test-utils";
import ResetPasswordForm from "../ResetPasswordForm";

const mocks = vi.hoisted(() => ({ changePassword: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({
  changePassword: mocks.changePassword,
}));
vi.mock("@teispace/next-themes", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock("react-hot-toast", () => {
  const mockedToast = { success: vi.fn(), error: vi.fn() };
  return { toast: mockedToast, default: mockedToast };
});

const fillForm = () => {
  fireEvent.change(screen.getByLabelText("Aktuelles Passwort"), {
    target: { value: "alt-pw" },
  });
  fireEvent.change(screen.getByLabelText("Neues Passwort"), {
    target: { value: "Neues-passwort-1" },
  });
  fireEvent.change(screen.getByLabelText("Neues Passwort bestätigen"), {
    target: { value: "Neues-passwort-1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Passwort ändern" }));
};

describe("ResetPasswordForm", () => {
  it("blocks the fields while the change is in flight and signs out other sessions", async () => {
    mocks.changePassword.mockImplementation(
      (_data: unknown, _options?: unknown): Promise<void> =>
        new Promise<void>(() => {}),
    );

    renderWithIntl(<ResetPasswordForm />);
    fillForm();

    await waitFor(() => expect(mocks.changePassword).toHaveBeenCalled());

    expect(mocks.changePassword).toHaveBeenCalledWith(
      {
        currentPassword: "alt-pw",
        newPassword: "Neues-passwort-1",
        revokeOtherSessions: true,
      },
      expect.anything(),
    );
    expect(screen.getByLabelText("Aktuelles Passwort")).toBeDisabled();
    expect(screen.getByLabelText("Neues Passwort")).toBeDisabled();
    expect(screen.getByLabelText("Neues Passwort bestätigen")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Passwort ändern" }),
    ).toBeDisabled();
    expect(
      screen.getByLabelText("Neues Passwort").closest("form"),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("shows the translated error instead of the exception text", async () => {
    mocks.changePassword.mockRejectedValue(new Error("network down"));

    renderWithIntl(<ResetPasswordForm />);
    fillForm();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Fehler beim Ändern des Passworts",
      ),
    );
    expect(
      screen.getByRole("button", { name: "Passwort ändern" }),
    ).toBeEnabled();
  });
});
