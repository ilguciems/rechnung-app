import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import toast from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";
import { server } from "@/tests/mocks/server";
import { renderWithIntl } from "@/tests/test-utils";
import CompanySection from "../CompanySection";

// mock toast
vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
  success: vi.fn(),
  error: vi.fn(),
}));

// The app's query client is a module-level singleton in the browser, so a
// company fetched by one test would otherwise be served stale to the next.
let queryClient: QueryClient | undefined;

function CaptureQueryClient() {
  queryClient = useQueryClient();
  return null;
}

const renderCompanySection = () =>
  renderWithIntl(
    <>
      <CaptureQueryClient />
      <CompanySection />
    </>,
  );

beforeEach(() => {
  server.resetHandlers();
  queryClient?.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("CompanySection", () => {
  const user = userEvent.setup();
  it("should fill out the new company form and submit", async () => {
    server.use(
      // mock company not found
      http.get(ROUTES.COMPANY, () => new HttpResponse(null, { status: 200 })),
    );

    renderCompanySection();

    expect(screen.getByText("Firmendaten eingeben")).toBeInTheDocument();
    expect(
      screen.queryByText("Firmendaten bearbeiten"),
    ).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText("Firmenname");
    expect(nameInput).toBeInTheDocument();
    await user.type(nameInput, "Test Company");

    const legalFormInput = screen.getByLabelText("Rechtsform");
    expect(legalFormInput).toBeInTheDocument();
    expect(legalFormInput).toHaveValue("KLEINGEWERBE");

    expect(
      screen.queryByText("Diese Rechtsform ist umsatzsteuerpflichtig."),
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Mein Unternehmen ist umsatzsteuerpflichtig."),
    ).toBeInTheDocument();

    await user.selectOptions(legalFormInput, "GMBH");
    expect(legalFormInput).toHaveValue("GMBH");

    expect(
      screen.queryByText("Mein Unternehmen ist umsatzsteuerpflichtig."),
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Diese Rechtsform ist umsatzsteuerpflichtig."),
    ).toBeInTheDocument();

    const streetInput = screen.getByLabelText("Straße");
    expect(streetInput).toBeInTheDocument();
    await user.type(streetInput, "Test Street");

    const houseNumberInput = screen.getByLabelText("Hausnummer");
    expect(houseNumberInput).toBeInTheDocument();
    await user.type(houseNumberInput, "123");

    const zipCodeInput = screen.getByLabelText("PLZ");
    expect(zipCodeInput).toBeInTheDocument();
    await user.type(zipCodeInput, "12345");

    const cityInput = screen.getByLabelText("Ort");
    expect(cityInput).toBeInTheDocument();
    await user.type(cityInput, "Test City");

    const countryInput = screen.getByLabelText("Land");
    expect(countryInput).toBeInTheDocument();

    expect(countryInput).toHaveValue("Deutschland");

    const phoneInput = screen.getByLabelText("Telefon");
    expect(phoneInput).toBeInTheDocument();
    await user.type(phoneInput, "01234567890");

    // Simulate onBlur
    await user.click(screen.getByText("Firmendaten eingeben"));
    expect(phoneInput).toHaveValue("+49 123 4567 890");

    const emailInput = screen.getByLabelText("E-Mail");
    expect(emailInput).toBeInTheDocument();
    await user.type(emailInput, "0mO7K@example.com");

    const bankInput = screen.getByLabelText("Bank");
    expect(bankInput).toBeInTheDocument();
    await user.type(bankInput, "Sparkasse");

    const ibanInput = screen.getByLabelText("IBAN");
    expect(ibanInput).toBeInTheDocument();
    await user.type(ibanInput, "DE56510200007515835538");
    expect(ibanInput).toHaveValue("DE56 5102 0000 7515 8355 38");

    const bicInput = screen.getByLabelText("BIC");
    expect(bicInput).toBeInTheDocument();
    await user.type(bicInput, "BHFBDEFF500");

    const handelsregisternummerInput = screen.getByLabelText(
      "Handelsregisternummer",
    );
    expect(handelsregisternummerInput).toBeInTheDocument();
    await user.type(handelsregisternummerInput, "123456789");

    const taxNumberInput = screen.getByLabelText("Steuernummer");
    expect(taxNumberInput).toBeInTheDocument();
    await user.type(taxNumberInput, "DE123456789");

    const vatInput = screen.getByLabelText(
      "Umsatzsteuer-Identifikationsnummer",
    );
    expect(vatInput).toBeInTheDocument();
    await user.type(vatInput, "DE123456789");

    expect(
      screen.getByText("Diese Rechtsform ist umsatzsteuerpflichtig."),
    ).toBeInTheDocument();

    const checkbox = screen.getByLabelText(
      "Diese Rechtsform ist umsatzsteuerpflichtig.",
    );
    expect(checkbox).toBeInTheDocument();

    expect(checkbox).toBeDisabled();

    expect(screen.queryByText("Erster Steuersatz in %")).toBeInTheDocument();
    expect(screen.queryByText("Zweiter Steuersatz in %")).toBeInTheDocument();

    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    expect(screen.getByText("Erster Steuersatz in %")).toBeInTheDocument();
    expect(screen.getByText("Zweiter Steuersatz in %")).toBeInTheDocument();

    const submitButton = screen.getByRole("button", { name: /speichern/i });
    expect(submitButton).toBeEnabled();

    await user.click(submitButton);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Unternehmensdaten gespeichert!",
      ),
    );

    expect(screen.getByText("Firmendaten bearbeiten")).toBeInTheDocument();
    expect(screen.queryByText("Firmendaten eingeben")).not.toBeInTheDocument();
  });
  it("clears the tax number error as soon as the VAT id is typed", async () => {
    const ui = userEvent.setup();
    renderCompanySection();

    await screen.findByText("Firmendaten bearbeiten");
    await ui.type(screen.getByLabelText("Firmenname"), " GmbH");
    await ui.click(screen.getByRole("button", { name: /speichern/i }));

    expect(
      await screen.findByText(
        "Bitte geben Sie entweder die Steuernummer oder die USt-IdNr. an.",
      ),
    ).toBeInTheDocument();

    await ui.type(
      screen.getByLabelText("Umsatzsteuer-Identifikationsnummer"),
      "DE123456789",
    );

    await waitFor(() => {
      expect(
        screen.queryByText(
          "Bitte geben Sie entweder die Steuernummer oder die USt-IdNr. an.",
        ),
      ).not.toBeInTheDocument();
    });
  });

  it("asks for the register number again when a legal form that needs one is chosen", async () => {
    const ui = userEvent.setup();
    renderCompanySection();

    await screen.findByText("Firmendaten bearbeiten");
    await ui.type(screen.getByLabelText("Firmenname"), " GmbH");
    await ui.click(screen.getByRole("button", { name: /speichern/i }));
    expect(
      await screen.findByText(
        "Handelsregisternummer ist für diese Rechtsform erforderlich.",
      ),
    ).toBeInTheDocument();

    const legalForm = screen.getByLabelText("Rechtsform");
    await ui.selectOptions(legalForm, "KLEINGEWERBE");
    await waitFor(() => {
      expect(
        screen.queryByText(
          "Handelsregisternummer ist für diese Rechtsform erforderlich.",
        ),
      ).not.toBeInTheDocument();
    });

    await ui.selectOptions(legalForm, "GMBH");
    expect(
      await screen.findByText(
        "Handelsregisternummer ist für diese Rechtsform erforderlich.",
      ),
    ).toBeInTheDocument();
  });

  it("re-checks the IBAN and BIC when the country changes", async () => {
    const ui = userEvent.setup();
    server.use(
      http.get(ROUTES.COMPANY, () =>
        HttpResponse.json({
          name: "Test Company",
          legalForm: "KLEINGEWERBE",
          street: "Teststraße",
          houseNumber: "1",
          zipCode: "12345",
          city: "Test City",
          country: "DE",
          phone: "+49123456789",
          email: "test@example.com",
          // Missing on purpose: the failed submit is what turns revalidation
          // on, without saving the company and resetting the form.
          bank: "",
          iban: "DE89 3704 0044 0532 0130 00",
          bic: "INGDDEFFXXX",
          steuernummer: "123/123/123",
          isSubjectToVAT: false,
          firstTaxRate: 19,
          secondTaxRate: 7,
        }),
      ),
    );
    renderCompanySection();

    await screen.findByText("Firmendaten bearbeiten");
    // A change makes the form dirty, which is what enables the submit button.
    await ui.type(screen.getByLabelText("Firmenname"), " GmbH");
    await ui.click(screen.getByRole("button", { name: /speichern/i }));
    expect(
      await screen.findByText("Bank ist erforderlich"),
    ).toBeInTheDocument();

    const country = screen.getByLabelText("Land");
    await ui.clear(country);
    await ui.type(country, "Österreich");
    await ui.keyboard("{Enter}");

    expect(
      await screen.findByText('IBAN sollte mit "AT" beginnen'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('BIC sollte den Ländercode "AT" enthalten'),
    ).toBeInTheDocument();
  });

  it("renders existing company", async () => {
    renderCompanySection();

    expect(
      await screen.findByText("Firmendaten bearbeiten"),
    ).toBeInTheDocument();

    expect(screen.queryByText("Firmendaten eingeben")).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText("Firmenname");
    expect(nameInput).toBeInTheDocument();
    expect(nameInput).toHaveValue("Test Company");

    const legalFormInput = screen.getByLabelText("Rechtsform");
    expect(legalFormInput).toBeInTheDocument();
    expect(legalFormInput).toHaveValue("GMBH");

    const streetInput = screen.getByLabelText("Straße");
    expect(streetInput).toBeInTheDocument();
    expect(streetInput).toHaveValue("Teststraße");

    const zipCodeInput = screen.getByLabelText("PLZ");
    expect(zipCodeInput).toBeInTheDocument();
    expect(zipCodeInput).toHaveValue("12345");

    const cityInput = screen.getByLabelText("Ort");
    expect(cityInput).toBeInTheDocument();
    expect(cityInput).toHaveValue("Test City");

    const countryInput = screen.getByLabelText("Land");
    expect(countryInput).toBeInTheDocument();
    expect(countryInput).toHaveValue("Deutschland");
  });

  it("only reports fields the user actually changed", async () => {
    server.use(
      http.get(ROUTES.COMPANY, () =>
        HttpResponse.json({
          name: "Test Company",
          legalForm: "GMBH",
          street: "Teststraße",
          houseNumber: "1",
          addressSupplement: null,
          zipCode: "12345",
          city: "Test City",
          country: "DE",
          phone: "+49123456789",
          email: "test@example.com",
          contactPoint: "Erika Mustermann",
          bank: "Sparkasse",
          iban: "DE89 3704 0044 0532 0130 00",
          bic: "COBADEFFXXX",
          handelsregisternummer: "HRB 12345",
          steuernummer: "12/345/67890",
          ustId: "DE123456789",
          isSubjectToVAT: true,
          firstTaxRate: 19,
          secondTaxRate: 7,
          eInvoiceEnabled: true,
          eInvoiceFormat: "HYBRID",
          defaultCustomerIsBusiness: true,
        }),
      ),
    );
    const ui = userEvent.setup();
    renderCompanySection();

    await screen.findByText("Firmendaten bearbeiten");
    expect(screen.getByRole("button", { name: /speichern/i })).toBeDisabled();
    await ui.type(screen.getByLabelText("Firmenname"), " Neu");
    await ui.click(screen.getByRole("button", { name: /speichern/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Firmenname")).toBeInTheDocument();
    expect(within(dialog).queryByText("Kundenkreis")).not.toBeInTheDocument();
  });
});
