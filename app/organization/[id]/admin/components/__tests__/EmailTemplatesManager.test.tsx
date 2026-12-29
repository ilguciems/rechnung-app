import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import {
  EMAIL_TEMPLATE_KINDS,
  SYSTEM_EMAIL_TEMPLATES,
} from "@/lib/email-templates";
import { toEmailTemplateList } from "@/lib/email-templates/dto";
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

const customRow = {
  id: "tpl-1",
  name: "Eigene Vorlage",
  kind: "INVOICE" as const,
  subject: "Eigene {{invoiceNumber}}",
  bodyHtml: "<p>Hallo {{customerName}}</p>",
  isDefault: false,
  createdAt: new Date("2026-12-28T10:00:00.000Z"),
  updatedAt: new Date("2026-12-28T10:00:00.000Z"),
};

const templatesResponse = () =>
  new Response(
    JSON.stringify({ templates: toEmailTemplateList([customRow], []) }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );

let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url === "/api/organization/email-templates") {
      return templatesResponse();
    }
    if (
      url === "/api/organization/email-templates/preferences" &&
      init?.method === "PATCH"
    ) {
      return templatesResponse();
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
    expect(screen.getAllByText("System").length).toBe(
      SYSTEM_EMAIL_TEMPLATES.length,
    );
    expect(screen.getAllByText("Standard").length).toBe(
      EMAIL_TEMPLATE_KINDS.length,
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

  it("makes a custom template the default and hides the built-in one", async () => {
    renderWithIntl(<EmailTemplatesManager />);
    const customName = await screen.findByText("Eigene Vorlage");
    const customRowElement = customName.closest("li") as HTMLElement;

    fireEvent.click(
      within(customRowElement).getByRole("button", {
        name: "Standardvorlage",
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/organization/email-templates/preferences",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ kind: "INVOICE", defaultTemplateId: "tpl-1" }),
        }),
      );
    });

    // Only the built-in template of INVOICE (the kind with a custom one) has
    // the visibility toggle.
    fireEvent.click(
      screen.getByRole("button", { name: "Systemvorlage ausblenden" }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/organization/email-templates/preferences",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ kind: "INVOICE", systemHidden: true }),
        }),
      );
    });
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
