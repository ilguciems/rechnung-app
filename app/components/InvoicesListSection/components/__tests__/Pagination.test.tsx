import { fireEvent } from "@testing-library/react";
import { renderWithIntl } from "@/tests/test-utils";
import Pagination from "../Pagination";

describe("invoices Pagination", () => {
  it("disables both buttons while the next page loads", () => {
    const onChange = vi.fn();
    const { getByRole } = renderWithIntl(
      <Pagination page={2} totalPages={5} onChange={onChange} disabled />,
    );

    const previous = getByRole("button", { name: "Zur vorherigen Seite" });
    const next = getByRole("button", { name: "Zur nächsten Seite" });

    expect(previous).toBeDisabled();
    expect(next).toBeDisabled();

    fireEvent.click(next);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the buttons usable when it is not disabled", () => {
    const onChange = vi.fn();
    const { getByRole } = renderWithIntl(
      <Pagination page={2} totalPages={5} onChange={onChange} />,
    );

    fireEvent.click(getByRole("button", { name: "Zur nächsten Seite" }));

    expect(onChange).toHaveBeenCalledWith(3);
  });
});
