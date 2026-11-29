import { fireEvent } from "@testing-library/react";
import { renderWithIntl } from "@/tests/test-utils";
import Pagination from "../Pagination";

describe("admin Pagination", () => {
  it("disables every button while the next page loads", () => {
    const onChange = vi.fn();
    const { getAllByRole } = renderWithIntl(
      <Pagination page={2} totalPages={5} onChange={onChange} disabled />,
    );

    const buttons = getAllByRole("button");
    expect(buttons.every((button) => button.hasAttribute("disabled"))).toBe(
      true,
    );

    fireEvent.click(buttons[0]);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the buttons usable when it is not disabled", () => {
    const onChange = vi.fn();
    const { getByRole } = renderWithIntl(
      <Pagination page={2} totalPages={5} onChange={onChange} />,
    );

    fireEvent.click(getByRole("button", { name: "Nächste Seite" }));

    expect(onChange).toHaveBeenCalledWith(3);
  });
});
