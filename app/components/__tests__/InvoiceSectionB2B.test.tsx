import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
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
