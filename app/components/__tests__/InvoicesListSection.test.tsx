import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { ROUTES } from "@/lib/api-routes";
import { periodRange } from "@/lib/invoice-period";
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

const renderList = (
  options: {
    searchParams?: string;
    onUrlUpdate?: (event: UrlUpdateEvent) => void;
  } = {},
) =>
  renderWithIntl(
    <NuqsTestingAdapter
      hasMemory
      searchParams={options.searchParams}
      onUrlUpdate={options.onUrlUpdate}
    >
      <CaptureQueryClient />
      <InvoicesListSection />
    </NuqsTestingAdapter>,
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

  it("shows the e-invoice loading label while downloading XML", async () => {
    let finishXml: () => void = () => {};
    const xmlGate = new Promise<void>((resolve) => {
      finishXml = resolve;
    });
    const payload = stornoPayload({
      invoiceNumber: "INV-123",
      documentType: "INVOICE",
      status: "OPEN",
      eInvoiceEnabled: true,
      stornoOf: null,
    });
    server.use(
      http.get(ROUTES.INVOICE_EINVOICE("st-1"), async () => {
        await xmlGate;
        return HttpResponse.text("<xml/>");
      }),
      http.get(/\/api\/invoices.*/, () => HttpResponse.json(payload)),
    );

    renderList();

    const invoiceNumberElement = await screen.findByText("INV-123");
    const invoiceRow = invoiceNumberElement.closest("li") as HTMLElement;
    await user.click(
      within(invoiceRow).getByRole("button", { name: /aktionen/i }),
    );
    await user.click(await screen.findByText("E-Rechnung (XML)"));

    expect(
      await screen.findByText("E-Rechnung (XML) wird erstellt..."),
    ).toBeInTheDocument();
    expect(screen.queryByText("PDF wird erstellt...")).not.toBeInTheDocument();

    finishXml();

    await waitFor(() => {
      expect(
        screen.queryByText("E-Rechnung (XML) wird erstellt..."),
      ).not.toBeInTheDocument();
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

  it("offers deleting the newest draft and sends its id with the request", async () => {
    const payload = stornoPayload({
      invoiceNumber: "INV-123",
      documentType: "INVOICE",
      status: "OPEN",
      stornoOf: null,
      deletable: true,
    });
    let deletedUrl: string | undefined;
    server.use(
      http.get(ROUTES.INVOICES, () => HttpResponse.json(payload)),
      http.delete("/api/invoices/last", ({ request }) => {
        deletedUrl = request.url;
        return HttpResponse.json({ success: true, deletedId: "st-1" });
      }),
    );

    renderList();

    const invoiceNumberElement = await screen.findByText("INV-123");
    const invoiceRow = invoiceNumberElement.closest("li") as HTMLElement;
    await user.click(
      within(invoiceRow).getByRole("button", { name: /aktionen/i }),
    );
    await user.click(await screen.findByText("Rechnung löschen"));

    expect(await screen.findByText("Sicher löschen?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Löschen" }));

    await waitFor(() => {
      expect(deletedUrl).toContain("/api/invoices/last?id=st-1");
    });
  });

  it("hides the delete action when the server says the draft is not deletable", async () => {
    renderList();

    const invoiceNumberElement = await screen.findByText("INV-123");
    const invoiceRow = invoiceNumberElement.closest("li") as HTMLElement;
    await user.click(
      within(invoiceRow).getByRole("button", { name: /aktionen/i }),
    );

    expect(
      await screen.findByRole("menuitem", { name: "Bearbeiten" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Rechnung löschen" }),
    ).not.toBeInTheDocument();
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
    const refund = within(row).getByText("Erstattet 21.12.2026");
    expect(row).toHaveClass("min-h-47.5");
    expect(refund.closest("p")).toHaveClass("line-clamp-3");
    expect(refund).toBeInTheDocument();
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
    expect(within(row).getByText("zu INV-123")).toBeInTheDocument();
  });
});

describe("InvoicesListSection filters", () => {
  const user = userEvent.setup();

  const captureRequests = () => {
    const requests: string[] = [];
    server.use(
      http.get(ROUTES.INVOICES, ({ request }) => {
        requests.push(new URL(request.url).search);
        return HttpResponse.json(stornoPayload());
      }),
    );
    return requests;
  };

  it("offers the statuses of the picked type and keeps the choice in the URL", async () => {
    const requests = captureRequests();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

    renderList({ onUrlUpdate });
    await screen.findByText("STO-2026-0001");

    const type = screen.getByLabelText("Typ");
    const status = screen.getByLabelText("Status");

    // A storno has no payment status; an invoice has no refund state.
    expect(
      within(status).getByRole("option", { name: "Bezahlt" }),
    ).toBeInTheDocument();
    expect(
      within(status).getByRole("option", { name: "Überfällig" }),
    ).toBeInTheDocument();
    expect(
      within(status).queryByRole("option", { name: "Rückzahlung offen" }),
    ).not.toBeInTheDocument();

    await user.selectOptions(type, "storno");

    expect(
      within(status).queryByRole("option", { name: "Überfällig" }),
    ).not.toBeInTheDocument();
    expect(
      within(status).getByRole("option", { name: "Rückzahlung offen" }),
    ).toBeInTheDocument();
    expect(
      within(status).getByRole("option", { name: "Erstattet" }),
    ).toBeInTheDocument();
    expect(
      within(status).queryByRole("option", { name: "Bezahlt" }),
    ).not.toBeInTheDocument();

    await user.selectOptions(status, "refund-pending");

    await waitFor(() => {
      expect(requests.at(-1)).toContain("type=storno");
      expect(requests.at(-1)).toContain("status=refund-pending");
    });
    const lastUpdate = onUrlUpdate.mock.calls.at(-1)?.[0];
    expect(lastUpdate?.searchParams.get("type")).toBe("storno");
    expect(lastUpdate?.searchParams.get("status")).toBe("refund-pending");
  });

  it("clears a status that does not fit the newly picked type", async () => {
    renderList({ searchParams: "?type=invoice&status=cancelled" });
    await screen.findByText("INV-123");

    expect(screen.getByLabelText("Status")).toHaveValue("cancelled");

    await user.selectOptions(screen.getByLabelText("Typ"), "storno");

    expect(screen.getByLabelText("Status")).toHaveValue("all");
  });

  it("restores filters from the URL and resets them", async () => {
    const requests = captureRequests();

    renderList({
      searchParams: "?type=storno&status=refunded&period=this-month",
    });
    await screen.findByText("STO-2026-0001");

    expect(screen.getByLabelText("Typ")).toHaveValue("storno");
    expect(screen.getByLabelText("Status")).toHaveValue("refunded");
    expect(screen.getByLabelText("Zeitraum")).toHaveValue("this-month");
    // The preset is resolved to plain Berlin days before it reaches the API.
    expect(requests[0]).toContain("status=refunded");
    expect(requests[0]).toMatch(/from=\d{4}-\d{2}-\d{2}/);
    expect(requests[0]).toMatch(/to=\d{4}-\d{2}-\d{2}/);

    await user.click(
      screen.getByRole("button", { name: "Filter zurücksetzen" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Typ")).toHaveValue("invoice");
      expect(screen.getByLabelText("Status")).toHaveValue("all");
      expect(screen.getByLabelText("Zeitraum")).toHaveValue("all");
    });
    expect(
      screen.queryByRole("button", { name: "Filter zurücksetzen" }),
    ).not.toBeInTheDocument();
    // The button vanished with the last filter; focus must not drop to <body>.
    await waitFor(() => {
      expect(screen.getByLabelText("Suche")).toHaveFocus();
    });
  });

  it("keeps the page height and puts the message in the middle placeholder when nothing matches", async () => {
    server.use(
      http.get(ROUTES.INVOICES, () =>
        HttpResponse.json({
          data: [],
          page: 1,
          pageSize: 5,
          total: 0,
          totalPages: 1,
        }),
      ),
    );

    renderList();

    const message = await screen.findByText("Keine Rechnungen gefunden");
    const card = message.closest("li") as HTMLElement;
    const list = card.parentElement as HTMLElement;

    expect(list.tagName).toBe("UL");
    expect(list.children).toHaveLength(5);
    expect(list.className).toContain("min-h-[62.375rem]");
    expect(list.className).toContain("sm:min-h-[44.875rem]");
    expect(message).toHaveAttribute("role", "status");
    expect([...list.children].indexOf(card)).toBe(2);

    // The other four slots are the same dashed placeholders as on a short page.
    const placeholder = [...list.children].find(
      (child) => child !== card,
    ) as HTMLElement;
    expect(placeholder).toHaveAttribute("aria-hidden", "true");
    expect(placeholder.className).toContain("border-dashed");
  });

  it("sends the overdue status filter picked from the dashboard", async () => {
    const requests = captureRequests();

    renderList({ searchParams: "?status=overdue" });
    await screen.findByText("STO-2026-0001");

    expect(screen.getByLabelText("Status")).toHaveValue("overdue");
    expect(requests[0]).toContain("status=overdue");
  });

  it("opens custom date inputs on the current month and sends the picked day", async () => {
    const requests = captureRequests();

    renderList();
    await screen.findByText("STO-2026-0001");

    await user.selectOptions(screen.getByLabelText("Zeitraum"), "custom");

    const fromInput = screen.getByLabelText("Von") as HTMLInputElement;
    const toInput = screen.getByLabelText("Bis") as HTMLInputElement;
    const month = periodRange("this-month");
    expect(fromInput.value).toBe(month.from);
    expect(toInput.value).toBe(month.to);

    fireEvent.change(fromInput, { target: { value: "2026-12-01" } });

    await waitFor(() => {
      expect(requests.at(-1)).toContain("from=2026-12-01");
      expect(requests.at(-1)).toContain(`to=${month.to}`);
    });
  });
});
