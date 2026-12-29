import { addDays } from "date-fns";
import { describe, expect, it } from "vitest";
import {
  PAYMENT_TERM_DAYS,
  REMINDER_DEADLINE_DAYS,
} from "@/lib/document-terms";
import {
  buildEmailTemplateVariables,
  EMAIL_TEMPLATE_KINDS,
  getEmailTemplateKind,
  getSystemTemplate,
  htmlToText,
  orderEmailTemplatesForKind,
  renderEmailTemplate,
  SYSTEM_EMAIL_TEMPLATES,
  unknownEmailTokens,
} from "@/lib/email-templates";
import { toEmailTemplateList } from "@/lib/email-templates/dto";
import { prepareEmailForSend } from "@/lib/email-templates/prepare-email";
import { sanitizeEmailHtml } from "@/lib/email-templates/sanitize";
import { formatDate } from "@/lib/format-date";

const invoice = {
  customerName: "Müller & Söhne <GmbH>",
  invoiceNumber: "INV-2026-0001",
  createdAt: "2026-01-15T10:00:00.000Z",
  total: 1234.5,
  documentType: "INVOICE" as const,
};

describe("email templates", () => {
  it("ships one system template for every purpose", () => {
    expect(SYSTEM_EMAIL_TEMPLATES.map((template) => template.kind)).toEqual(
      EMAIL_TEMPLATE_KINDS,
    );
    for (const kind of EMAIL_TEMPLATE_KINDS) {
      const template = getSystemTemplate(kind);
      expect(template.source).toBe("system");
      expect(template.subject.length).toBeGreaterThan(0);
      expect(template.bodyHtml.length).toBeGreaterThan(0);
      expect(template.bodyHtml).toContain(
        "<p>Mit freundlichen Grüßen</p>\n<p>Ihr {{orgName}} Team</p>",
      );
      expect(unknownEmailTokens(template.subject, template.bodyHtml)).toEqual(
        [],
      );
    }
  });

  it("maps the dialog context to the template purpose", () => {
    expect(getEmailTemplateKind(invoice, "invoice")).toBe("INVOICE");
    expect(
      getEmailTemplateKind({ documentType: "STORNO" as const }, "invoice"),
    ).toBe("STORNO");
    expect(getEmailTemplateKind(invoice, "reminder", 1)).toBe("REMINDER_1");
    expect(getEmailTemplateKind(invoice, "reminder", 2)).toBe("REMINDER_2");
    expect(getEmailTemplateKind(invoice, "reminder", 3)).toBe("REMINDER_3");
  });

  it("escapes values in HTML but not in the subject", () => {
    const rendered = renderEmailTemplate(
      {
        subject: "Rechnung {{invoiceNumber}} für\n{{customerName}}",
        bodyHtml: "<p>Hallo {{customerName}}</p><p>{{amount}}</p>",
      },
      {
        customerName: invoice.customerName,
        orgName: "Muster Org",
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: "",
        amount: "1.234,50 €",
        dueDate: "",
        originalInvoiceNumber: "",
        today: "",
      },
    );

    expect(rendered.subject).toBe(
      "Rechnung INV-2026-0001 für Müller & Söhne <GmbH>",
    );
    expect(rendered.bodyHtml).toBe(
      "<p>Hallo Müller &amp; Söhne &lt;GmbH&gt;</p><p>1.234,50 €</p>",
    );
  });

  it("reports unknown tokens and leaves them untouched", () => {
    expect(
      unknownEmailTokens("{{invoiceNumber}} {{ mystery }}", "<p>{{foo}}</p>"),
    ).toEqual(["mystery", "foo"]);
    const rendered = renderEmailTemplate(
      { subject: "{{unknown}}", bodyHtml: "<p>{{unknown}}</p>" },
      {
        customerName: "",
        orgName: "",
        invoiceNumber: "",
        invoiceDate: "",
        amount: "",
        dueDate: "",
        originalInvoiceNumber: "",
        today: "",
      },
    );
    expect(rendered).toEqual({
      subject: "{{unknown}}",
      bodyHtml: "<p>{{unknown}}</p>",
    });
  });

  it("builds the same due date as the documents", () => {
    const invoiceVars = buildEmailTemplateVariables(
      invoice,
      "INVOICE",
      "Muster Org",
      new Date("2026-02-01T10:00:00.000Z"),
    );
    expect(invoiceVars.invoiceDate).toBe("15.01.2026");
    expect(invoiceVars.dueDate).toBe(
      formatDate(addDays(new Date(invoice.createdAt), PAYMENT_TERM_DAYS)),
    );

    const now = new Date("2026-02-01T10:00:00.000Z");
    const reminderVars = buildEmailTemplateVariables(
      invoice,
      "REMINDER_2",
      "Muster Org",
      now,
    );
    expect(reminderVars.dueDate).toBe(
      formatDate(addDays(now, REMINDER_DEADLINE_DAYS)),
    );
  });

  it("fills storno and amount values", () => {
    const vars = buildEmailTemplateVariables(
      {
        ...invoice,
        documentType: "STORNO",
        stornoOf: { invoiceNumber: "INV-2025-0042" },
      },
      "STORNO",
      "Muster Org",
    );
    expect(vars.orgName).toBe("Muster Org");
    expect(vars.originalInvoiceNumber).toBe("INV-2025-0042");
    expect(vars.dueDate).toBe("");
    expect(vars.amount).toMatch(/^1\.234,50\s€$/);
  });
});

describe("email template defaults and visibility", () => {
  const row = (
    id: string,
    kind: "INVOICE" | "REMINDER_2",
    isDefault = false,
  ) => ({
    id,
    name: `Vorlage ${id}`,
    kind,
    subject: "Betreff",
    bodyHtml: "<p>Hallo</p>",
    isDefault,
    createdAt: new Date("2026-12-28T10:00:00.000Z"),
    updatedAt: new Date("2026-12-28T10:00:00.000Z"),
  });

  const ofKind = <T extends { kind: string }>(list: T[], kind: string) =>
    list.filter((template) => template.kind === kind);

  it("makes the built-in template the default while no custom one is flagged", () => {
    const list = toEmailTemplateList([row("a", "INVOICE")], []);
    const invoice = ofKind(list, "INVOICE");
    expect(invoice.filter((template) => template.isDefault)).toHaveLength(1);
    expect(invoice).toContainEqual(
      expect.objectContaining({ id: "system:INVOICE", isDefault: true }),
    );
    expect(invoice).toContainEqual(
      expect.objectContaining({ id: "a", isDefault: false }),
    );
  });

  it("uses a flagged custom template as default regardless of the built-in one", () => {
    const list = toEmailTemplateList([row("a", "INVOICE", true)], []);
    const invoice = ofKind(list, "INVOICE");
    expect(invoice).toContainEqual(
      expect.objectContaining({ id: "a", isDefault: true }),
    );
    expect(invoice).toContainEqual(
      expect.objectContaining({
        id: "system:INVOICE",
        isDefault: false,
        hidden: false,
      }),
    );
  });

  it("hides the built-in template only while a custom one exists", () => {
    const withCustom = toEmailTemplateList(
      [row("a", "INVOICE", true)],
      [{ kind: "INVOICE", systemHidden: true }],
    );
    expect(
      withCustom.find((template) => template.id === "system:INVOICE"),
    ).toMatchObject({ hidden: true, isDefault: false });

    const withoutCustom = toEmailTemplateList(
      [],
      [{ kind: "INVOICE", systemHidden: true }],
    );
    expect(
      withoutCustom.find((template) => template.id === "system:INVOICE"),
    ).toMatchObject({ hidden: false, isDefault: true });
  });

  it("falls back to the first custom template when the built-in one is hidden", () => {
    const list = toEmailTemplateList(
      [row("a", "INVOICE"), row("b", "INVOICE")],
      [{ kind: "INVOICE", systemHidden: true }],
    );
    const invoice = ofKind(list, "INVOICE");
    expect(invoice.find((template) => template.id === "a")).toMatchObject({
      isDefault: true,
    });
    expect(invoice.find((template) => template.id === "b")).toMatchObject({
      isDefault: false,
    });
  });

  it("orders the dialog with the default first and drops hidden templates", () => {
    const list = toEmailTemplateList(
      [row("a", "INVOICE"), row("b", "INVOICE", true)],
      [],
    );
    const ordered = orderEmailTemplatesForKind(ofKind(list, "INVOICE"));
    expect(ordered.map((template) => template.id)).toEqual([
      "b",
      "system:INVOICE",
      "a",
    ]);

    const hidden = orderEmailTemplatesForKind([
      { ...SYSTEM_EMAIL_TEMPLATES[0], hidden: true },
      {
        ...SYSTEM_EMAIL_TEMPLATES[0],
        id: "custom",
        source: "custom",
        isDefault: true,
      },
    ]);
    expect(hidden.map((template) => template.id)).toEqual(["custom"]);
  });
});

describe("email HTML preparation", () => {
  it("converts HTML into a readable plain-text fallback", () => {
    expect(
      htmlToText(
        "<p>Hallo&nbsp;Welt &amp; Co.</p><ul><li>Eins</li><li>Zwei</li></ul><p>Ende</p>",
      ),
    ).toBe("Hallo Welt & Co.\n\n- Eins\n- Zwei\n\nEnde");
  });

  it("keeps image alt text and separates table cells in the text part", () => {
    expect(
      htmlToText(
        '<p>Gruß</p><p><img src="x.png" alt="Signatur"></p><table><tr><td>Pos</td><td>Betrag</td></tr><tr><td>1</td><td>10,00</td></tr></table>',
      ),
    ).toBe("Gruß\n\nSignatur\n\nPos\tBetrag\n1\t10,00");
  });

  it("removes scripts and unsafe links before wrapping", () => {
    const clean = sanitizeEmailHtml(
      '<p>Hallo</p><script>alert(1)</script><a href="javascript:alert(1)">Link</a>',
    );
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>Hallo</p>");

    const prepared = prepareEmailForSend({
      subject: "Betreff <Test>",
      html: "<p>Hallo</p><script>alert(1)</script>",
    });
    expect(prepared.html).toContain("<!DOCTYPE html>");
    expect(prepared.html).toContain("<title>Betreff &lt;Test&gt;</title>");
    expect(prepared.html).toContain("<p>Hallo</p>");
    expect(prepared.html).not.toContain("script");
    expect(prepared.text).toBe("Hallo");
  });
});
