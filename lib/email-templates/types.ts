export const EMAIL_TEMPLATE_KINDS = [
  "INVOICE",
  "STORNO",
  "REMINDER_1",
  "REMINDER_2",
  "REMINDER_3",
] as const;

export type EmailTemplateKind = (typeof EMAIL_TEMPLATE_KINDS)[number];

/** System templates ship with the app; custom templates live in the database. */
export type EmailTemplateSource = "system" | "custom";

export const EMAIL_TEMPLATE_TOKENS = [
  "customerName",
  "orgName",
  "invoiceNumber",
  "invoiceDate",
  "amount",
  "dueDate",
  "originalInvoiceNumber",
  "today",
] as const;

export type EmailTemplateToken = (typeof EMAIL_TEMPLATE_TOKENS)[number];

export type EmailTemplateVariables = Record<EmailTemplateToken, string>;

export type EmailTemplate = {
  id: string;
  source: EmailTemplateSource;
  kind: EmailTemplateKind;
  name: string;
  subject: string;
  bodyHtml: string;
  createdAt?: string;
  updatedAt?: string;
  /** Preselected and listed first in the send dialog for its kind. */
  isDefault?: boolean;
  /** Built-in template hidden in the send dialog while custom templates exist. */
  hidden?: boolean;
};

/** The editable fields of a template, shared by the API and the admin form. */
export type EmailTemplateInput = {
  name: string;
  kind: EmailTemplateKind;
  subject: string;
  bodyHtml: string;
};
