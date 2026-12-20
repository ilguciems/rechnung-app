import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { ROUTES } from "@/lib/api-routes";
import { server } from "@/tests/mocks/server";
import { renderWithIntl } from "@/tests/test-utils";
import InvoiceSection from "../InvoiceSection";

// The app's query client is a module-level singleton in the browser, so a
// company fetched by one test would otherwise be served stale to the next.
let queryClient: QueryClient | undefined;

function CaptureQueryClient() {
  queryClient = useQueryClient();
  return null;
}

const renderForm = () =>
  renderWithIntl(
    <>
      <CaptureQueryClient />
      <InvoiceSection />
    </>,
  );

const companyMock = (overrides: Record<string, unknown> = {}) =>
  server.use(
    http.get(ROUTES.COMPANY, () =>
      HttpResponse.json({
        isSubjectToVAT: true,
        firstTaxRate: 19,
        secondTaxRate: 7,
        eInvoiceEnabled: false,
        defaultCustomerIsBusiness: true,
        ...overrides,
      }),
    ),
  );

beforeEach(() => {
  queryClient?.clear();
});

describe("InvoiceSection reverse charge", () => {
  it("hides the switch for a company that does not charge VAT", async () => {
    companyMock({ isSubjectToVAT: false });

    renderForm();

    // The company has loaded once the VAT rate select is there — for a §19
    // company it is not, so wait for a field every company has.
    expect(
      await screen.findByLabelText("USt-IdNr. des Kunden (optional)"),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Steuerschuldnerschaft des Leistungsempfängers/),
    ).not.toBeInTheDocument();
  });

  it("asks for the buyer's VAT ID and drops the tax rate once enabled", async () => {
    companyMock();

    renderForm();

    const switchInput = await screen.findByLabelText(
      /Steuerschuldnerschaft des Leistungsempfängers/,
    );
    expect(screen.getByLabelText(/Steuersatz/)).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Für Reverse Charge wird die USt-IdNr. des Kunden benötigt",
      ),
    ).not.toBeInTheDocument();

    await userEvent.click(switchInput);

    // The label loses "(optional)" and the missing identifier is reported at
    // once; the item rows carry no VAT rate on a §13b document.
    expect(screen.getByLabelText("USt-IdNr. des Kunden")).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Für Reverse Charge wird die USt-IdNr. des Kunden benötigt",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Steuersatz/)).not.toBeInTheDocument();

    const vatId = screen.getByLabelText("USt-IdNr. des Kunden");
    await userEvent.type(vatId, "123");
    expect(
      await screen.findByText(
        "Ungültige USt-IdNr. (erwartet z. B. DE123456789)",
      ),
    ).toBeInTheDocument();

    await userEvent.clear(vatId);
    await userEvent.type(vatId, "de123456789");
    await waitFor(() => {
      expect(
        screen.queryByText(/USt-IdNr\. des Kunden benötigt|Ungültige USt-IdNr/),
      ).not.toBeInTheDocument();
    });

    await userEvent.click(switchInput);
    await waitFor(() => {
      expect(
        screen.getByLabelText("USt-IdNr. des Kunden (optional)"),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Steuersatz/)).toBeInTheDocument();
  });

  it("hides the switch and the VAT ID for a private customer", async () => {
    companyMock({ eInvoiceEnabled: true, defaultCustomerIsBusiness: true });

    renderForm();

    const b2b = await screen.findByLabelText("Geschäftskunde (B2B)");
    // The VAT ID and the §13b switch belong to the business card, so they
    // collapse together with it instead of floating below the card.
    const businessCard = b2b.closest("div.rounded") as HTMLElement;
    expect(
      await within(businessCard).findByLabelText(
        /Steuerschuldnerschaft des Leistungsempfängers/,
      ),
    ).toBeInTheDocument();
    expect(
      within(businessCard).getByLabelText("USt-IdNr. des Kunden (optional)"),
    ).toBeInTheDocument();
    expect(
      within(businessCard).getByLabelText("Lieferantennummer (optional)"),
    ).toBeInTheDocument();

    await userEvent.click(b2b);

    await waitFor(() => {
      expect(
        screen.queryByLabelText(
          /Steuerschuldnerschaft des Leistungsempfängers/,
        ),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByLabelText("USt-IdNr. des Kunden (optional)"),
    ).not.toBeInTheDocument();
  });
});
