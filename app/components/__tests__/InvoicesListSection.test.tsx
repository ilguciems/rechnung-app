import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { ROUTES } from "@/lib/api-routes";
import { togglePaidSpy } from "@/tests/mocks/handlers";
import { server } from "@/tests/mocks/server";
import { renderWithIntl } from "@/tests/test-utils";
import InvoicesListSection from "../InvoicesListSection";

window.URL.createObjectURL = vi.fn();
window.URL.revokeObjectURL = vi.fn();
HTMLAnchorElement.prototype.click = vi.fn();

// The app's query client is a module-level singleton in the browser, so rows
// cached by one test would otherwise be served stale to the next.
let queryClient: QueryClient | undefined;

function CaptureQueryClient() {
  queryClient = useQueryClient();
  return null;
}

const renderList = () =>
  renderWithIntl(
    <>
      <CaptureQueryClient />
      <InvoicesListSection />
    </>,
  );

const stornoPayload = (overrides: Record<string, unknown> = {}) => ({
  data: [
    {
      id: "st-1",
      invoiceNumber: "STO-2026-0001",
      customerNumber: "KND-123",
      customerName: "John Doe",
      createdAt: "2022-01-02T00:00:00.000Z",
      isPaid: false,
      status: "ISSUED",
      documentType: "STORNO",
      paidAtIssue: false,
      refundedAt: null,
      stornoOf: { id: "1", invoiceNumber: "INV-123", isPaid: true },
      stornos: [],
      dispatchedAt: "2022-01-02T00:00:00.000Z",
      dispatchChannel: "EMAIL",
      eInvoiceEnabled: false,
      editable: false,
      items: [{ quantity: -1, unitPrice: 100 }],
      ...overrides,
    },
  ],
  page: 1,
  pageSize: 5,
  total: 1,
  totalPages: 1,
});

const todayLocal = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);

  return local.toISOString().slice(0, 10);
};

beforeEach(() => {
  queryClient?.clear();
});

describe("InvoicesListSection", () => {
  const user = userEvent.setup();

  it("renders invoice and interacts (toggle paid and download)", async () => {
    renderList();

    expect(
      await screen.findByText("Gespeicherte Rechnungen"),
    ).toBeInTheDocument();

    const invoiceNumberElement = await screen.findByText("INV-123");
    expect(invoiceNumberElement).toBeInTheDocument();

    const invoiceRow = invoiceNumberElement.closest("li");
    expect(invoiceRow).toBeInTheDocument();

    expect(
      within(invoiceRow as HTMLElement).getByText("Offen"),
    ).toBeInTheDocument();

    const actionButton = within(invoiceRow as HTMLElement).getByRole("button", {
      name: /aktionen/i,
    });
    await user.click(actionButton);

    const setPaidMenuItem = await screen.findByText(/Bezahlt setzen/i);
    expect(setPaidMenuItem).toBeInTheDocument();

    await user.click(setPaidMenuItem);

    await waitFor(() => {
      expect(togglePaidSpy).toHaveBeenCalledTimes(1);
      expect(togglePaidSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: "1" }),
      );
    });

    await user.click(actionButton);

    const downloadMenuItem = await screen.findByText("Rechnung als PDF");
    await user.click(downloadMenuItem);

    await waitFor(() => {
      expect(window.URL.createObjectURL).toHaveBeenCalled();
      expect(window.URL.revokeObjectURL).toHaveBeenCalled();
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
    });
  });

  it("offers editing an untouched draft and opens the prefilled modal", async () => {
    renderList();

    const invoiceNumberElement = await screen.findByText("INV-123");
    const invoiceRow = invoiceNumberElement.closest("li") as HTMLElement;
    const actionButton = within(invoiceRow).getByRole("button", {
      name: /aktionen/i,
    });
    await user.click(actionButton);

    await user.click(await screen.findByText("Bearbeiten"));

    expect(
      await screen.findByText("Rechnung INV-123 bearbeiten"),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText(/Kundenname/i)).toHaveValue("John Doe");
  });
});

describe("InvoicesListSection refund date", () => {
  const user = userEvent.setup();

  const openRefundAction = async () => {
    const row = (await screen.findByText("STO-2026-0001")).closest(
      "li",
    ) as HTMLElement;
    await user.click(within(row).getByRole("button", { name: /aktionen/i }));

    return row;
  };

  it("records the refund date of a storno of a paid invoice", async () => {
    let sent: unknown;
    server.use(
      http.get(ROUTES.INVOICES, () => HttpResponse.json(stornoPayload())),
      http.patch(ROUTES.INVOICE("st-1"), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: "st-1" });
      }),
    );

    renderList();

    const row = await openRefundAction();
    expect(within(row).getByText("Rückzahlung offen")).toBeInTheDocument();

    await user.click(
      await screen.findByRole("menuitem", { name: "Rückzahlung erfasst" }),
    );

    expect(
      await screen.findByText("Rückzahlung zu STO-2026-0001"),
    ).toBeInTheDocument();
    // The date input starts on today; saving sends exactly that day.
    expect(screen.getByLabelText("Rückzahlungsdatum")).toHaveValue(
      todayLocal(),
    );
    await user.click(screen.getByRole("button", { name: "Speichern" }));

    await waitFor(() => {
      expect(sent).toEqual({ refundedAt: todayLocal() });
    });
  });

  it("shows a recorded refund and lets the user change or remove it", async () => {
    let sent: unknown;
    server.use(
      http.get(ROUTES.INVOICES, () =>
        HttpResponse.json(
          stornoPayload({ refundedAt: "2026-12-21T00:00:00.000Z" }),
        ),
      ),
      http.patch(ROUTES.INVOICE("st-1"), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: "st-1" });
      }),
    );

    renderList();

    const row = await openRefundAction();
    expect(
      within(row).getByText("Erstattet am 21.12.2026"),
    ).toBeInTheDocument();
    expect(
      within(row).queryByText("Rückzahlung offen"),
    ).not.toBeInTheDocument();

    await user.click(
      await screen.findByRole("menuitem", {
        name: "Rückzahlungsdatum bearbeiten",
      }),
    );
    expect(screen.getByLabelText("Rückzahlungsdatum")).toHaveValue(
      "2026-12-21",
    );

    await user.click(screen.getByRole("button", { name: "Eintrag entfernen" }));

    await waitFor(() => {
      expect(sent).toEqual({ refundedAt: null });
    });
  });

  it("offers no refund for a storno of an invoice that was never paid", async () => {
    server.use(
      http.get(ROUTES.INVOICES, () =>
        HttpResponse.json(
          stornoPayload({
            stornoOf: { id: "1", invoiceNumber: "INV-123", isPaid: false },
          }),
        ),
      ),
    );

    renderList();

    const row = await openRefundAction();

    expect(
      within(row).queryByText("Rückzahlung offen"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Rückzahlung erfasst" }),
    ).not.toBeInTheDocument();
    expect(within(row).getByText("zur Rechnung INV-123")).toBeInTheDocument();
  });
});
