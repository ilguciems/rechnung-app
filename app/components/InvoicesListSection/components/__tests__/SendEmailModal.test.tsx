import type { QueryClient } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { SYSTEM_EMAIL_TEMPLATES } from "@/lib/email-templates";
import { renderWithIntl } from "@/tests/test-utils";
import type { Invoice } from "../../helpers";
import { SendEmailModal } from "../SendEmailModal";

vi.mock("@teispace/next-themes", () => ({
  ThemeProvider: ({ children }: { children: unknown }) => children,
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: { user: { id: "user-1" } },
    isPending: false,
  }),
}));

vi.mock("@/app/components/RichTextEditor", () => ({
  RichTextEditor: ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock("@/app/components/EmailPreview", () => ({
  EmailPreview: ({
    subject,
    bodyHtml,
  }: {
    subject: string;
    bodyHtml: string;
  }) => (
    <div data-testid="email-preview">
      {subject}::{bodyHtml}
    </div>
  ),
}));

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  total: 119,
  createdAt: "2026-02-01T10:00:00.000Z",
  documentType: "INVOICE",
  stornoOf: null,
  lastReminderLevel: 0,
  invoiceSentAt: null,
} as unknown as Invoice;

const customTemplate = {
  id: "tpl-1",
  source: "custom",
  kind: "INVOICE",
  name: "Eigene Rechnung",
  subject: "Eigene {{invoiceNumber}}",
  bodyHtml: "<p>Hallo {{customerName}}</p>",
};

let fetchMock: Mock<typeof fetch>;

let queryClient: QueryClient | undefined;

function CaptureQueryClient() {
  queryClient = useQueryClient();
  return null;
}

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url === "/api/organization/email-templates") {
      return new Response(
        JSON.stringify({
          templates: [...SYSTEM_EMAIL_TEMPLATES, customTemplate],
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    }
    if (url === "/api/organization/membership/my") {
      return new Response(JSON.stringify({ name: "Musterfirma" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/send-invoice")) {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);
  queryClient?.clear();
});

describe("SendEmailModal", () => {
  it("renders a system template, switches to a custom one and sends HTML", async () => {
    const onClose = vi.fn();
    renderWithIntl(
      <SendEmailModal
        invoice={invoice}
        type="invoice"
        level={1}
        isOpen
        onClose={onClose}
      />,
    );

    expect(screen.getByLabelText("Betreff")).toHaveValue(
      "Rechnung INV-2026-0001",
    );
    const initialBody = (
      screen.getByLabelText("Nachricht") as HTMLTextAreaElement
    ).value;
    expect(initialBody).toContain("Sehr geehrte(r) Ada Lovelace");
    expect(initialBody).toMatch(/Rechnung INV-2026-0001[\s\S]*119,00/);
    await waitFor(() =>
      expect(
        (screen.getByLabelText("Nachricht") as HTMLTextAreaElement).value,
      ).toContain("Ihr Musterfirma Team"),
    );

    await screen.findByRole("option", {
      name: "Eigene Rechnung (eigene)",
    });
    fireEvent.change(screen.getByLabelText("Vorlage"), {
      target: { value: "tpl-1" },
    });

    expect(screen.getByLabelText("Betreff")).toHaveValue(
      "Eigene INV-2026-0001",
    );
    expect(screen.getByLabelText("Nachricht")).toHaveValue(
      "<p>Hallo Ada Lovelace</p>",
    );

    fireEvent.click(screen.getByRole("button", { name: "Vorschau anzeigen" }));
    expect(screen.getByTestId("email-preview")).toHaveTextContent(
      "Eigene INV-2026-0001::<p>Hallo Ada Lovelace</p>",
    );

    fireEvent.click(screen.getByRole("button", { name: "Senden" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/invoices/inv-1/send-invoice",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const sendCall = fetchMock.mock.calls.find(
      ([url]) => url === "/api/invoices/inv-1/send-invoice",
    );
    const payload = JSON.parse(
      String((sendCall?.[1] as RequestInit | undefined)?.body),
    );
    expect(payload).toMatchObject({
      to: "ada@example.com",
      subject: "Eigene INV-2026-0001",
    });
    expect(payload.html).toContain("<p>Hallo Ada Lovelace</p>");
    expect(payload.html).not.toContain("{{");
    expect(payload).not.toHaveProperty("message");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("preselects the default template of the purpose", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/organization/email-templates") {
        return new Response(
          JSON.stringify({
            templates: [
              ...SYSTEM_EMAIL_TEMPLATES,
              { ...customTemplate, isDefault: true },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (url === "/api/organization/membership/my") {
        return new Response(JSON.stringify({ name: "Musterfirma" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithIntl(<CaptureQueryClient />);
    queryClient?.clear();

    renderWithIntl(
      <SendEmailModal
        invoice={invoice}
        type="invoice"
        level={1}
        isOpen
        onClose={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Vorlage")).toHaveValue("tpl-1"),
    );

    expect(screen.getByLabelText("Betreff")).toHaveValue(
      "Eigene INV-2026-0001",
    );
    expect(
      (screen.getByLabelText("Nachricht") as HTMLTextAreaElement).value,
    ).toBe("<p>Hallo Ada Lovelace</p>");
  });

  it("keeps the user's edits when the organization name arrives late", async () => {
    let resolveOrg: ((response: Response) => void) | undefined;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/organization/email-templates") {
        return new Response(JSON.stringify({ templates: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url === "/api/organization/membership/my") {
        return new Promise<Response>((resolve) => {
          resolveOrg = resolve;
        });
      }
      return new Response("{}", { status: 404 });
    });

    renderWithIntl(<CaptureQueryClient />);
    queryClient?.clear();

    renderWithIntl(
      <SendEmailModal
        invoice={invoice}
        type="invoice"
        level={1}
        isOpen
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Betreff"), {
      target: { value: "Mein eigener Betreff" },
    });
    await waitFor(() => expect(resolveOrg).toBeDefined());
    resolveOrg?.(
      new Response(JSON.stringify({ name: "Musterfirma" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByLabelText("Betreff")).toHaveValue(
      "Mein eigener Betreff",
    );

    // The organization name did arrive: picking the template again renders it.
    fireEvent.change(screen.getByLabelText("Vorlage"), {
      target: { value: "system:INVOICE" },
    });
    expect(
      (screen.getByLabelText("Nachricht") as HTMLTextAreaElement).value,
    ).toContain("Ihr Musterfirma Team");
  });
});
