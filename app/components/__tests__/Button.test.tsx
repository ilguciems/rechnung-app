import { fireEvent, render, screen } from "@testing-library/react";
import { Button, LinkButton } from "@/app/components/Button";

describe("Button", () => {
  it("keeps the label in place while loading", () => {
    const { rerender } = render(<Button>Einloggen</Button>);
    const button = screen.getByRole("button", { name: "Einloggen" });

    expect(button).not.toHaveAttribute("aria-busy");

    rerender(<Button loading>Einloggen</Button>);

    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName("Einloggen");
    expect(button).toHaveTextContent("Einloggen");

    const label = screen.getByText("Einloggen");
    expect(label).toHaveClass("opacity-0");
    expect(button.querySelector("svg")).toHaveClass("absolute");
  });

  it("blocks a disabled LinkButton", () => {
    const onClick = vi.fn();

    render(
      <LinkButton href="/sign-up" disabled onClick={onClick}>
        Konto erstellen
      </LinkButton>,
    );

    const link = screen.getByRole("link", { name: "Konto erstellen" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");
    expect(link).toHaveClass("cursor-not-allowed");

    fireEvent.click(link);

    expect(onClick).not.toHaveBeenCalled();
  });
});
