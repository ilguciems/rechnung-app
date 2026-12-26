import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { ROUTES } from "@/lib/api-routes";
import { server } from "@/tests/mocks/server";
import { renderWithIntl } from "@/tests/test-utils";
import DashboardSection from "../DashboardSection";

// The app's query client is a module-level singleton in the browser, so rows
// cached by one test would otherwise be served stale to the next.
let queryClient: QueryClient | undefined;

function CaptureQueryClient() {
  queryClient = useQueryClient();
  return null;
}

const renderDashboard = () =>
  renderWithIntl(
    <>
      <CaptureQueryClient />
      <DashboardSection />
    </>,
  );

const payload = (overrides: Record<string, unknown> = {}) => ({
  summary: {
    openAmount: 269,
    openCount: 2,
    overdueAmount: 150,
    overdueCount: 1,
    draftCount: 3,
    refundPendingAmount: 40,
    refundPendingCount: 1,
  },
  overdue: [
    {
      id: "inv-2",
      invoiceNumber: "INV-2026-0002",
      customerNumber: "KND-0001",
      customerName: "Muster GmbH",
      createdAt: "2026-11-01T10:00:00.000Z",
      total: 150,
    },
  ],
  recent: [
    {
      id: "inv-3",
      invoiceNumber: "INV-2026-0003",
      customerNumber: "KND-0002",
      customerName: "Beispiel AG",
      createdAt: "2026-12-01T10:00:00.000Z",
      total: 119,
      documentType: "INVOICE",
      status: "PAID",
      refundedAt: null,
      overdue: false,
      refundPending: false,
    },
    {
      id: "sto-1",
      invoiceNumber: "STO-2026-0001",
      customerNumber: "KND-0003",
      customerName: "Muster GmbH",
      createdAt: "2026-12-02T10:00:00.000Z",
      total: -100,
      documentType: "STORNO",
      status: "ISSUED",
      refundedAt: null,
      overdue: false,
      refundPending: true,
    },
  ],
  ...overrides,
});

beforeEach(() => {
  queryClient?.clear();
});

describe("DashboardSection", () => {
  it("links the summary cards to the filtered invoice list", async () => {
    server.use(http.get(ROUTES.DASHBOARD, () => HttpResponse.json(payload())));

    const { findByText, getByRole } = renderDashboard();

    expect(await findByText("Überfällige Rechnungen")).toBeInTheDocument();
    expect(getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    expect(getByRole("link", { name: "Neue Rechnung" })).toHaveAttribute(
      "href",
      "/invoices/new",
    );

    expect(getByRole("link", { name: /^Offene Forderungen/ })).toHaveAttribute(
      "href",
      "/invoices?status=open&dispatched=true",
    );
    expect(getByRole("link", { name: /^Überfällig/ })).toHaveAttribute(
      "href",
      "/invoices?status=overdue",
    );
    expect(getByRole("link", { name: /^Entwürfe/ })).toHaveAttribute(
      "href",
      "/invoices?status=open&dispatched=false",
    );
    expect(getByRole("link", { name: /^Rückzahlung offen/ })).toHaveAttribute(
      "href",
      "/invoices?type=storno&status=refund-pending",
    );
  });

  it("lists overdue and recent invoices with their state", async () => {
    server.use(http.get(ROUTES.DASHBOARD, () => HttpResponse.json(payload())));

    const { findByText, getByRole } = renderDashboard();
    await findByText("Überfällige Rechnungen");

    const overdue = getByRole("region", { name: "Überfällige Rechnungen" });
    expect(
      within(overdue).getByRole("link", { name: /INV-2026-0002/ }),
    ).toHaveAttribute("href", "/invoices?q=INV-2026-0002");
    expect(within(overdue).getByText("Überfällig")).toBeInTheDocument();

    const recent = getByRole("region", { name: "Letzte Rechnungen" });
    expect(within(recent).getByText("Bezahlt")).toBeInTheDocument();
    expect(within(recent).getByText("Rückzahlung offen")).toBeInTheDocument();
    // The list filters by invoices by default, so a storno link asks for all
    // document types or the search would land on an empty view.
    expect(
      within(recent).getByRole("link", { name: /STO-2026-0001/ }),
    ).toHaveAttribute("href", "/invoices?type=all&q=STO-2026-0001");
    expect(
      within(recent).getByRole("link", { name: /INV-2026-0003/ }),
    ).toHaveAttribute("href", "/invoices?q=INV-2026-0003");
  });

  it("welcomes a company without invoices instead of showing zero cards", async () => {
    const empty = payload({
      summary: {
        openAmount: 0,
        openCount: 0,
        overdueAmount: 0,
        overdueCount: 0,
        draftCount: 0,
        refundPendingAmount: 0,
        refundPendingCount: 0,
      },
      overdue: [],
      recent: [],
    });
    server.use(http.get(ROUTES.DASHBOARD, () => HttpResponse.json(empty)));

    const { findByText, queryByRole } = renderDashboard();

    expect(await findByText("Noch keine Rechnungen")).toBeInTheDocument();
    expect(
      queryByRole("link", { name: /^Offene Forderungen/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Dashboard" }),
    ).toBeVisible();
  });
});
