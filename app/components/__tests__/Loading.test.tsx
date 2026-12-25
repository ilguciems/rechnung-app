import { render, screen, waitFor } from "@testing-library/react";
import LoadingDialog from "@/app/components/LoadingDialog";
import { LoadingState } from "@/app/components/LoadingState";
import PageLoader from "@/app/components/PageLoader";

describe("loading primitives", () => {
  it("announces an inline loading state", () => {
    render(<LoadingState label="Wird geladen..." helper="Bitte warten" />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Wird geladen...");
    expect(status).toHaveTextContent("Bitte warten");
  });

  it("renders a page loader inside the content instead of a fixed overlay", () => {
    render(<PageLoader label="Seite wird geladen..." />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Seite wird geladen...");
    expect(status.parentElement).not.toHaveClass("fixed");
  });

  it("renders a blocking dialog, locks scroll and restores focus", async () => {
    render(<button type="button">Trigger</button>);
    const trigger = screen.getByRole("button", { name: "Trigger" });
    trigger.focus();

    const { rerender } = render(
      <LoadingDialog open title="PDF wird erstellt..." helper="Bitte warten" />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "PDF wird erstellt...",
    });
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<LoadingDialog open={false} title="PDF wird erstellt..." />);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe("");
    expect(trigger).toHaveFocus();
  });
});
