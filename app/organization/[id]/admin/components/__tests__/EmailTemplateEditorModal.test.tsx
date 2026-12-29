import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { renderWithIntl } from "@/tests/test-utils";
import { EmailTemplateEditorModal } from "../EmailTemplateEditorModal";

vi.mock("@teispace/next-themes", () => ({
  ThemeProvider: ({ children }: { children: unknown }) => children,
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));

vi.mock("@/app/components/RichTextEditor", () => ({
  RichTextEditor: ({
    label,
    value,
    onChange,
    error,
  }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
  }) => (
    <div>
      <span>{label}</span>
      <textarea
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <p>{error}</p>}
    </div>
  ),
}));

vi.mock("@/app/components/EmailPreview", () => ({
  EmailPreview: () => <div data-testid="email-preview" />,
}));

let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  fetchMock = vi.fn(async () => {
    return new Response(
      JSON.stringify({
        template: { id: "tpl-1", name: "Meine Vorlage" },
      }),
      {
        status: 201,
        headers: { "content-type": "application/json" },
      },
    );
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);
});

describe("EmailTemplateEditorModal", () => {
  it("does not shout about an empty body before submit and saves a custom template", async () => {
    const onClose = vi.fn();
    renderWithIntl(
      <EmailTemplateEditorModal
        mode="create"
        template={null}
        defaultKind="INVOICE"
        onClose={onClose}
      />,
    );

    expect(screen.queryByText("Nachricht erforderlich")).toBeNull();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Meine Vorlage" },
    });
    fireEvent.change(screen.getByLabelText("Verwendung"), {
      target: { value: "REMINDER_2" },
    });
    fireEvent.change(screen.getByLabelText("Betreff"), {
      target: { value: "Mahnung {{invoiceNumber}}" },
    });
    fireEvent.change(screen.getByLabelText("Nachricht"), {
      target: { value: "<p>Hallo {{customerName}}</p>" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/organization/email-templates",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const call = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(call[1].body))).toEqual({
      name: "Meine Vorlage",
      kind: "REMINDER_2",
      subject: "Mahnung {{invoiceNumber}}",
      bodyHtml: "<p>Hallo {{customerName}}</p>",
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
