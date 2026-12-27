import { fireEvent } from "@testing-library/react";
import { renderWithIntl } from "@/tests/test-utils";
import StatisticsSection from "../StatisticsSection";

vi.mock("next/navigation", () => {
  const searchParams = new URLSearchParams();

  return {
    usePathname: () => "/",
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useSearchParams: () => searchParams,
  };
});

vi.mock("@teispace/next-themes", () => ({
  useTheme: () => ({ theme: "light" }),
}));

// The chart library is irrelevant here; the loading state is what matters.
vi.mock("recharts", () => {
  throw new Error("recharts is not needed in this test");
});

const statsPayload = (monthCount: number) =>
  new Response(
    JSON.stringify({
      stats: {
        totalRevenue: 1000,
        cancelledAmount: 250,
        cancelledCount: 2,
        invoiceCount: 12,
        averageInvoice: 83.33,
        averagePaymentDays: 17.4,
        pendingAmount: 200,
        overdueAmount: 50,
        expectedNext14Days: 10,
      },
      chartData: Array.from({ length: monthCount }, (_, index) => ({
        monthKey: `2026-${String(index + 1).padStart(2, "0")}`,
        month: `M${index + 1}`,
        revenue: 100,
        pending: 20,
      })),
      cashFlow: Array.from({ length: monthCount }, (_, index) => ({
        monthKey: `2026-${String(index + 1).padStart(2, "0")}`,
        month: `M${index + 1}`,
        billed: 120,
        received: 90,
        refunded: 10,
      })),
      aging: [
        { bucket: "notDue", amount: 150 },
        { bucket: "d1_30", amount: 50 },
        { bucket: "d31_60", amount: 0 },
        { bucket: "d61_90", amount: 0 },
        { bucket: "over90", amount: 0 },
      ],
      topCustomers: [
        {
          customerId: "c-1",
          name: "Muster GmbH",
          amount: 800,
          count: 4,
          share: 0.8,
        },
      ],
      customerTypes: [
        { type: "business", amount: 800, count: 3, share: 0.8 },
        { type: "private", amount: 200, count: 1, share: 0.2 },
      ],
      customerBase: { newCustomers: 2, returningCustomers: 3 },
      paymentMethods: [
        { method: "Überweisung", amount: 800, count: 3, share: 0.8 },
        { method: null, amount: 200, count: 1, share: 0.2 },
      ],
      delivery: { email: 3, post: 1, eInvoice: 1 },
      vatBreakdown: [
        { kind: "rate", rate: 19, net: 800, vat: 152 },
        { kind: "smallBusiness", net: 200, vat: 0 },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

describe("StatisticsSection", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    // The default range resolves; every other range stays pending forever.
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      const range = new URL(url, "http://localhost").searchParams.get("range");

      return range === "6m"
        ? Promise.resolve(statsPayload(6))
        : new Promise<Response>(() => {});
    });
  });

  it("keeps the previous range visible while the next one loads", async () => {
    const { findByText, getByRole, container } = renderWithIntl(
      <StatisticsSection />,
    );

    await findByText("Gesamtumsatz");
    const filterBefore = container.querySelector("fieldset");
    expect(filterBefore).not.toBeNull();
    expect(container.querySelector(".animate-pulse")).toBeNull();

    fireEvent.click(getByRole("button", { name: "12 Monate" }));

    // The new range never resolves, so the previous one stays on screen:
    // no skeleton, the cards remain, but the panel is dimmed and busy.
    const busy = container.querySelector('[aria-busy="true"]');
    expect(busy).not.toBeNull();
    expect(busy?.className).toContain("opacity-60");
    expect(container.querySelector(".animate-pulse")).toBeNull();
    expect(container.querySelector("section[aria-labelledby]")).not.toBeNull();

    const filterDuringLoad = container.querySelector("fieldset");
    expect(filterDuringLoad).toBe(filterBefore);
    expect(getByRole("button", { name: "12 Monate" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows the cancellation volume for the period and the current receivables", async () => {
    const { findByText, getByRole, getByText } = renderWithIntl(
      <StatisticsSection />,
    );

    await findByText("Im Zeitraum");
    expect(getByText("Storniert")).toBeInTheDocument();
    expect(getByText("2 Stornorechnungen")).toBeInTheDocument();
    expect(getByText("Rechnungen")).toBeInTheDocument();
    expect(getByText(/pro Rechnung/)).toBeInTheDocument();
    expect(getByText("Ø Zahlungsdauer")).toBeInTheDocument();
    expect(getByText("17,4 Tage")).toBeInTheDocument();
    expect(getByText("Zahlungsverlauf")).toBeInTheDocument();
    expect(getByText("Zahlungsarten & Versand")).toBeInTheDocument();
    expect(getByText("Zahlungsarten")).toBeInTheDocument();
    expect(getByText("Überweisung")).toBeInTheDocument();
    expect(getByText("Ohne Angabe")).toBeInTheDocument();
    expect(getByText("Versand")).toBeInTheDocument();
    expect(getByText("E-Mail")).toBeInTheDocument();
    expect(getByText("E-Rechnung: 1 von 4")).toBeInTheDocument();
    expect(getByText("Umsatzsteuer")).toBeInTheDocument();
    expect(getByText("19 %")).toBeInTheDocument();
    expect(getByText("§ 19 UStG (Kleinunternehmer)")).toBeInTheDocument();
    expect(getByText("Gesamt")).toBeInTheDocument();
    expect(getByText("Top-Kunden")).toBeInTheDocument();
    expect(getByText(/4 Rechnungen/)).toBeInTheDocument();
    expect(getByText("Kundenstruktur")).toBeInTheDocument();
    expect(getByText("Geschäftskunden")).toBeInTheDocument();
    expect(getByText("Privatkunden")).toBeInTheDocument();
    expect(getByText("Neukunden")).toBeInTheDocument();
    expect(getByText("Wiederkehrende Kunden")).toBeInTheDocument();
    expect(getByText("2 Kunden")).toBeInTheDocument();
    expect(getByText("3 Kunden")).toBeInTheDocument();
    expect(getByRole("link", { name: "Muster GmbH" })).toHaveAttribute(
      "href",
      "/invoices?q=Muster+GmbH",
    );
    expect(
      getByText("Stand heute, unabhängig vom Zeitraum"),
    ).toBeInTheDocument();
    expect(getByText("Fälligkeitsstruktur")).toBeInTheDocument();
    expect(getByText("Nicht fällig")).toBeInTheDocument();
    expect(getByText("1–30 Tage überfällig")).toBeInTheDocument();

    // The charts belong to the period, so they sit above the current status.
    const follows = (before: HTMLElement, after: HTMLElement) =>
      before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING;

    const revenueChart = getByText("Umsatzübersicht");
    const cashFlowChart = getByText("Zahlungsverlauf");
    const payments = getByText("Zahlungsarten & Versand");
    const vatBreakdown = getByText("Umsatzsteuer");
    const topCustomers = getByText("Top-Kunden");
    const customerStructure = getByText("Kundenstruktur");
    const currentStatus = getByText("Aktueller Stand");

    expect(follows(revenueChart, cashFlowChart)).toBeTruthy();
    expect(follows(cashFlowChart, payments)).toBeTruthy();
    expect(follows(payments, vatBreakdown)).toBeTruthy();
    expect(follows(vatBreakdown, topCustomers)).toBeTruthy();
    expect(follows(topCustomers, customerStructure)).toBeTruthy();
    expect(follows(customerStructure, currentStatus)).toBeTruthy();
    expect(
      follows(currentStatus, getByText("Fälligkeitsstruktur")),
    ).toBeTruthy();
  });
});
