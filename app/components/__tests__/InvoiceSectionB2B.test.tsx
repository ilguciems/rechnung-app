import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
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

beforeEach(() => {
  queryClient?.clear();
});

describe("InvoiceSection B2B checkbox", () => {
  it("shows the checkbox when e-invoicing is on and defaults it from the company", async () => {
    server.use(
      http.get(ROUTES.COMPANY, () =>
        HttpResponse.json({
          isSubjectToVAT: false,
          eInvoiceEnabled: true,
          defaultCustomerIsBusiness: false,
        }),
      ),
    );

    renderForm();

    const checkbox = await screen.findByLabelText("Geschäftskunde (B2B)");

    await waitFor(() => expect(checkbox).not.toBeChecked());
    expect(
      screen.getByText(/Nur Geschäftskunden erhalten E-Rechnungen/),
    ).toBeInTheDocument();
    // A private customer needs no electronic address: the fields stay hidden
    // once the company default has arrived and the exit animation finished.
    await waitFor(() => {
      expect(
        screen.queryByLabelText("Elektronische Adresse (optional)"),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText("Adress-Schema")).not.toBeInTheDocument();
  });

  it("hides the electronic address fields while the checkbox is off and shows them again when it is on", async () => {
    server.use(
      http.get(ROUTES.COMPANY, () =>
        HttpResponse.json({
          isSubjectToVAT: false,
          eInvoiceEnabled: true,
          defaultCustomerIsBusiness: true,
        }),
      ),
    );

    renderForm();

    const checkbox = await screen.findByLabelText("Geschäftskunde (B2B)");
    await waitFor(() => expect(checkbox).toBeChecked());

    expect(
      await screen.findByLabelText("Elektronische Adresse (optional)"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Adress-Schema")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Lieferantennummer (optional)"),
    ).toBeInTheDocument();
    expect(checkbox).toHaveAttribute("aria-expanded", "true");
    expect(checkbox).toHaveAttribute(
      "aria-controls",
      "customer-electronic-address-fields",
    );
    expect(checkbox).toHaveAccessibleDescription(
      "Nur Geschäftskunden erhalten E-Rechnungen. Für Privatkunden wird die normale PDF-Rechnung versandt.",
    );

    await userEvent.click(checkbox);

    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => {
      expect(
        screen.queryByLabelText("Elektronische Adresse (optional)"),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText("Adress-Schema")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Lieferantennummer (optional)"),
    ).not.toBeInTheDocument();
  });

  const b2bCompany = () =>
    server.use(
      http.get(ROUTES.COMPANY, () =>
        HttpResponse.json({
          isSubjectToVAT: false,
          eInvoiceEnabled: true,
          defaultCustomerIsBusiness: true,
        }),
      ),
    );

  it("requires an electronic address as soon as a routing scheme is selected", async () => {
    b2bCompany();

    renderForm();

    expect(
      await screen.findByLabelText("Elektronische Adresse (optional)"),
    ).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByLabelText("Adress-Schema"),
      "0204",
    );

    // The label loses "(optional)" and the missing value is reported at once,
    // without waiting for a submit.
    expect(screen.getByLabelText("Elektronische Adresse")).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Für das gewählte Schema wird eine elektronische Adresse benötigt",
      ),
    ).toBeInTheDocument();
  });

  it("checks the electronic address against the scheme as it changes", async () => {
    b2bCompany();

    renderForm();

    const address = await screen.findByLabelText(
      "Elektronische Adresse (optional)",
    );
    const scheme = screen.getByLabelText("Adress-Schema");

    await userEvent.type(address, "123");
    expect(
      await screen.findByText("Ungültige E-Mail-Adresse"),
    ).toBeInTheDocument();

    await userEvent.selectOptions(scheme, "0204");
    expect(
      await screen.findByText(
        "Ungültige Leitweg-ID (erwartet z. B. 04011000-12345-34)",
      ),
    ).toBeInTheDocument();

    await userEvent.selectOptions(scheme, "0088");
    expect(
      await screen.findByText("Ungültige GLN (13 Ziffern erwartet)"),
    ).toBeInTheDocument();

    await userEvent.clear(address);
    expect(
      await screen.findByText(
        "Für das gewählte Schema wird eine elektronische Adresse benötigt",
      ),
    ).toBeInTheDocument();

    await userEvent.type(address, "04011000-12345-34");
    await waitFor(() => {
      expect(
        screen.queryByText(/Ungültige Leitweg-ID|Für das gewählte Schema/),
      ).not.toBeInTheDocument();
    });

    // The same value under the email scheme is not an email address.
    await userEvent.selectOptions(scheme, "EM");
    expect(
      await screen.findByText("Ungültige E-Mail-Adresse"),
    ).toBeInTheDocument();

    // Empty under the email scheme: optional again, no error.
    await userEvent.clear(address);
    await waitFor(() => {
      expect(
        screen.queryByText("Ungültige E-Mail-Adresse"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText("Elektronische Adresse (optional)")).toBe(
      address,
    );
  });

  it("clears the address error when a customer without a routing scheme is picked", async () => {
    b2bCompany();

    renderForm();

    const scheme = await screen.findByLabelText("Adress-Schema");
    await userEvent.selectOptions(scheme, "0204");
    expect(
      await screen.findByText(
        "Für das gewählte Schema wird eine elektronische Adresse benötigt",
      ),
    ).toBeInTheDocument();

    const name = screen.getByLabelText(/Kundenname/i);
    await userEvent.type(name, "Peter");
    await userEvent.click(
      await screen.findByRole(
        "option",
        { name: /Peter Fischer/ },
        { timeout: 3000 },
      ),
    );

    await waitFor(() => {
      expect(
        screen.queryByText(
          "Für das gewählte Schema wird eine elektronische Adresse benötigt",
        ),
      ).not.toBeInTheDocument();
    });
    expect(scheme).toHaveValue("EM");
    expect(
      screen.getByLabelText("Elektronische Adresse (optional)"),
    ).toBeInTheDocument();
  });

  it("hides the checkbox while e-invoicing is off", async () => {
    renderForm();

    // The tax select only exists once the company (with isSubjectToVAT) loaded.
    await waitFor(() =>
      expect(screen.getByLabelText(/Steuersatz/i)).toBeInTheDocument(),
    );
    expect(
      screen.queryByLabelText("Geschäftskunde (B2B)"),
    ).not.toBeInTheDocument();
  });
});
