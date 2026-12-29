import type { EmailTemplate, EmailTemplateKind } from "./types";

const ids: Record<EmailTemplateKind, string> = {
  INVOICE: "system:INVOICE",
  STORNO: "system:STORNO",
  REMINDER_1: "system:REMINDER_1",
  REMINDER_2: "system:REMINDER_2",
  REMINDER_3: "system:REMINDER_3",
};

export const SYSTEM_TEMPLATE_IDS = ids;

/**
 * Ready-made templates that ship with the app. They are read-only in the UI;
 * an organization can duplicate one into a custom template and edit that copy.
 */
export const SYSTEM_EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  {
    id: ids.INVOICE,
    source: "system",
    kind: "INVOICE",
    name: "Rechnung",
    subject: "Rechnung {{invoiceNumber}}",
    bodyHtml: [
      "<p>Sehr geehrte(r) {{customerName}},</p>",
      "<p>anbei erhalten Sie die Rechnung {{invoiceNumber}} vom {{invoiceDate}} über {{amount}}.</p>",
      "<p>Wir bitten um zeitnahe Begleichung bis zum {{dueDate}}.</p>",
      "<p>Mit freundlichen Grüßen</p>",
      "<p>Ihr {{orgName}} Team</p>",
    ].join("\n"),
  },
  {
    id: ids.STORNO,
    source: "system",
    kind: "STORNO",
    name: "Stornorechnung",
    subject: "Stornorechnung {{invoiceNumber}}",
    bodyHtml: [
      "<p>Sehr geehrte(r) {{customerName}},</p>",
      "<p>anbei erhalten Sie die Stornorechnung {{invoiceNumber}} zur Rechnung {{originalInvoiceNumber}} über {{amount}}.</p>",
      "<p>Der Betrag wird erstattet.</p>",
      "<p>Mit freundlichen Grüßen</p>",
      "<p>Ihr {{orgName}} Team</p>",
    ].join("\n"),
  },
  {
    id: ids.REMINDER_1,
    source: "system",
    kind: "REMINDER_1",
    name: "Zahlungserinnerung",
    subject: "Zahlungserinnerung zur Rechnung {{invoiceNumber}}",
    bodyHtml: [
      "<p>Sehr geehrte(r) {{customerName}},</p>",
      "<p>sicherlich haben Sie übersehen, die Rechnung {{invoiceNumber}} über {{amount}} zu begleichen. Wir bitten Sie, dies in den nächsten Tagen nachzuholen.</p>",
      "<p>Mit freundlichen Grüßen</p>",
      "<p>Ihr {{orgName}} Team</p>",
    ].join("\n"),
  },
  {
    id: ids.REMINDER_2,
    source: "system",
    kind: "REMINDER_2",
    name: "1. Mahnung",
    subject: "1. Mahnung zur Rechnung {{invoiceNumber}}",
    bodyHtml: [
      "<p>Sehr geehrte(r) {{customerName}},</p>",
      "<p>leider konnten wir bisher keinen Zahlungseingang zur Rechnung {{invoiceNumber}} feststellen. Bitte überweisen Sie den fälligen Betrag bis spätestens zum {{dueDate}}.</p>",
      "<p>Mit freundlichen Grüßen</p>",
      "<p>Ihr {{orgName}} Team</p>",
    ].join("\n"),
  },
  {
    id: ids.REMINDER_3,
    source: "system",
    kind: "REMINDER_3",
    name: "2. Mahnung / Letzte Mahnung",
    subject: "LETZTE MAHNUNG zur Rechnung {{invoiceNumber}}",
    bodyHtml: [
      "<p>Sehr geehrte(r) {{customerName}},</p>",
      "<p>auf unsere bisherigen Mahnungen haben Sie nicht reagiert. Dies ist die letzte Mahnung. Sollte die Zahlung nicht bis zum {{dueDate}} bei uns eingehen, sehen wir uns gezwungen, rechtliche Schritte einzuleiten.</p>",
      "<p>Mit freundlichen Grüßen</p>",
      "<p>Ihr {{orgName}} Team</p>",
    ].join("\n"),
  },
];

export function getSystemTemplate(kind: EmailTemplateKind): EmailTemplate {
  const template = SYSTEM_EMAIL_TEMPLATES.find((item) => item.kind === kind);
  if (!template) {
    throw new Error(`No system email template for ${kind}`);
  }
  return template;
}
