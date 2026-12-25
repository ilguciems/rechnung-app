import { renderWithIntl } from "@/tests/test-utils";
import { NavLink } from "../NavLink";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let pathname = "/profile/user-1";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
}));

describe("NavLink", () => {
  it("marks the active entry with aria-current in the sidebar", () => {
    pathname = "/profile/user-1";

    const { getByRole } = renderWithIntl(
      <NavLink
        href="/profile/user-1"
        text="Profile"
        title="Profile"
        variant="sidebar"
      />,
    );

    expect(getByRole("link", { name: "Profile" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("omits aria-current for the other entries", () => {
    pathname = "/";

    const { getByRole } = renderWithIntl(
      <NavLink href="/admin" text="Admin" title="Admin" variant="sidebar" />,
    );

    expect(getByRole("link", { name: "Admin" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("marks a parent entry active for nested routes but keeps the dashboard exact", () => {
    pathname = "/invoices/new";

    const { getByRole } = renderWithIntl(
      <>
        <NavLink
          href="/invoices"
          text="Invoices"
          title="Invoices"
          variant="sidebar"
        />
        <NavLink
          href="/"
          text="Dashboard"
          title="Dashboard"
          variant="sidebar"
        />
      </>,
    );

    expect(getByRole("link", { name: "Invoices" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(getByRole("link", { name: "Dashboard" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("keeps the real href on the active entry so a view can be left", () => {
    pathname = "/company";

    const { getByRole } = renderWithIntl(
      <NavLink
        href="/company"
        text="Unternehmen"
        title="Unternehmen"
        variant="sidebar"
      />,
    );

    expect(getByRole("link", { name: "Unternehmen" })).toHaveAttribute(
      "href",
      "/company",
    );
  });
});
