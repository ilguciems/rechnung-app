import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { SYSTEM_EMAIL_TEMPLATES } from "@/lib/email-templates";
import { renderWithIntl } from "@/tests/test-utils";
import { EmailTemplatesManager } from "../EmailTemplatesManager";

vi.mock("@teispace/next-themes", () => ({
  ThemeProvider: ({ children }: { children: unknown }) => children,
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));

vi.mock("../EmailTemplateEditorModal", () => ({
  EmailTemplateEditorModal: ({
    mode,
    template,
    defaultKind,
  }: {
    mode: string;
    template: { name: string } | null;
    defaultKind: string;
  }) => (
    <div data-testid="template-editor">
      {mode}:{template?.name ?? "new"}:{defaultKind}
    </div>
  ),
}));

const customTemplate = {
  id: "tpl-1",
  source: "custom",
  kind: "INVOICE",
  name: "Eigene Vorlage",
  subject: "Eigene {{invoiceNumber}}",
  bodyHtml: "<p>Hallo {{customerName}}</p>",
};

let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
    if (
      url === "/api/organization/email-templates/tpl-1" &&
      init?.method === "DELETE"
    ) {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);
});

describe("EmailTemplatesManager", () => {
  it("lists system and custom templates and opens duplicate/create editors", async () => {
    renderWithIntl(<EmailTemplatesManager />);

    const customName = await screen.findByText("Eigene Vorlage");
    const customRow = customName.closest("li");
    expect(customRow).not.toBeNull();
    expect(
      within(customRow as HTMLElement).getByText("Eigene"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Standard").length).toBe(
      SYSTEM_EMAIL_TEMPLATES.length,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "Kopie erstellen" })[0],
    );
    expect(screen.getByTestId("template-editor")).toHaveTextContent(
      "duplicate:Rechnung:INVOICE",
    );

    fireEvent.click(screen.getByRole("button", { name: "Neue Vorlage" }));
    expect(screen.getByTestId("template-editor")).toHaveTextContent(
      "create:new:INVOICE",
    );
  });

  it("deletes a custom template after confirmation", async () => {
    renderWithIntl(<EmailTemplatesManager />);
    const customName = await screen.findByText("Eigene Vorlage");
    const customRow = customName.closest("li") as HTMLElement;

    fireEvent.click(
      within(customRow).getByRole("button", {
        name: "Löschen: Eigene Vorlage",
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Löschen" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/organization/email-templates/tpl-1",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });
});
