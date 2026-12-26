import { fireEvent, screen, waitFor } from "@testing-library/react";
import { toast } from "react-hot-toast";
import { renderWithIntl } from "@/tests/test-utils";
import EditNameModal from "../EditNameModal";

const mocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@teispace/next-themes", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock("react-hot-toast", () => {
  const mockedToast = { success: vi.fn(), error: vi.fn() };
  return { toast: mockedToast, default: mockedToast };
});
vi.mock("@/lib/auth-client", () => ({ updateUser: mocks.updateUser }));

const submitName = (value: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Name bearbeiten" }));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
};

describe("EditNameModal", () => {
  it("saves the trimmed name and refreshes the page", async () => {
    mocks.updateUser.mockImplementation(
      (_data: unknown, options?: { onSuccess?: () => void }) => {
        options?.onSuccess?.();
        return Promise.resolve();
      },
    );

    renderWithIntl(<EditNameModal name="John Doe" />);
    submitName("  Erika Muster  ");

    await waitFor(() =>
      expect(mocks.updateUser).toHaveBeenCalledWith(
        { name: "Erika Muster" },
        expect.anything(),
      ),
    );
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toast.success).toHaveBeenCalledWith("Name aktualisiert");
  });

  it("keeps the dialog open when the server refuses the change", async () => {
    mocks.updateUser.mockImplementation(
      (
        _data: unknown,
        options?: { onError?: (ctx: { error: { message: string } }) => void },
      ) => {
        options?.onError?.({ error: { message: "Name nicht erlaubt" } });
        return Promise.resolve();
      },
    );

    renderWithIntl(<EditNameModal name="John Doe" />);
    submitName("Erika Muster");

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Name nicht erlaubt"),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
