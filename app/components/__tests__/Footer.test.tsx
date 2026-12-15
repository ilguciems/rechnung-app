import { render, screen } from "@testing-library/react";
import Footer from "../Footer";

describe("Footer", () => {
  it("links the Xeradea credits to the GitHub repository", () => {
    render(<Footer />);

    const link = screen.getByRole("link", { name: "Powered by Xeradea" });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/ilguciems/rechnung-app",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
