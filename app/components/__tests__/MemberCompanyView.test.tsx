import { fireEvent, screen } from "@testing-library/react";
import type { Company } from "@/lib/zod-schema";
import { renderWithIntl } from "@/tests/test-utils";
import MemberCompanyView from "../MemberCompanyView";

vi.mock("@/hooks", () => ({
  useCompany: () => ({ data: null }),
}));

const company = {
  name: "Test GmbH",
  legalForm: "GMBH",
  street: "Teststraße",
  houseNumber: "1",
  addressSupplement: null,
  zipCode: "10115",
  city: "Berlin",
  country: "DE",
  phone: "+49301234567",
  email: "test@example.com",
  contactPoint: "Erika Mustermann",
  bank: "Commerzbank",
  iban: "DE89 3704 0044 0532 0130 00",
  bic: "COBADEFFXXX",
  steuernummer: "12/345/67890",
  ustId: null,
  handelsregisternummer: null,
  isSubjectToVAT: true,
  firstTaxRate: 19,
  secondTaxRate: 7,
  eInvoiceEnabled: true,
  eInvoiceFormat: "HYBRID",
  defaultCustomerIsBusiness: false,
  logoUrl: null,
} as unknown as Company;

describe("MemberCompanyView", () => {
  it("renders complete, translated details as a semantic read-only view", () => {
    const { container } = renderWithIntl(
      <MemberCompanyView company={company} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Unternehmensdaten" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Diese Informationen können nur von Administratoren bearbeitet werden.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Bearbeiten" }),
    ).not.toBeInTheDocument();

    for (const section of [
      "Adresse",
      "Kontakt",
      "Bankverbindung",
      "Steuern",
      "E-Rechnung",
    ]) {
      expect(
        screen.getByRole("heading", { level: 3, name: section }),
      ).toBeInTheDocument();
    }

    expect(screen.getByText("GmbH", { exact: true })).toBeInTheDocument();
    expect(
      screen.getByText("Deutschland", { exact: true }),
    ).toBeInTheDocument();
    expect(screen.getByText("Erika Mustermann")).toBeInTheDocument();
    expect(screen.getAllByText("Ja", { exact: true })).toHaveLength(2);
    expect(
      screen.getByText("Überwiegend Privatkunden (B2C)"),
    ).toBeInTheDocument();
    expect(screen.getByText("DE89 **** **** 3000")).toBeInTheDocument();
    expect(
      screen.getByText("PDF mit eingebetteter XRechnung (ZUGFeRD)"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(container.querySelectorAll("dl")).toHaveLength(5);
  });

  it("offers the edit action only when the caller allows editing", () => {
    const onEdit = vi.fn();

    renderWithIntl(<MemberCompanyView company={company} onEdit={onEdit} />);

    const editButton = screen.getByRole("button", { name: "Bearbeiten" });
    expect(
      screen.queryByText(
        "Diese Informationen können nur von Administratoren bearbeitet werden.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Änderungen gelten nur für neue Rechnungen; bereits ausgestellte Dokumente bleiben unverändert.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(editButton);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("offers the logo action only when the caller allows it", () => {
    const onEditLogo = vi.fn();

    renderWithIntl(
      <MemberCompanyView
        company={company}
        onEdit={() => {}}
        onEditLogo={onEditLogo}
      />,
    );

    const logoButton = screen.getByRole("button", { name: "Logo hinzufügen" });
    fireEvent.click(logoButton);
    expect(onEditLogo).toHaveBeenCalledTimes(1);
  });

  it("labels the logo action for an existing logo", () => {
    renderWithIntl(
      <MemberCompanyView
        company={{ ...company, logoUrl: "/api/assets/logo_company-1_1.png" }}
        onEdit={() => {}}
        onEditLogo={() => {}}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Logo ändern" }),
    ).toBeInTheDocument();
  });
});
