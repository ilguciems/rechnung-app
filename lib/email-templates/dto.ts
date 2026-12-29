import type { EmailTemplate, EmailTemplateKind } from "./types";

export type EmailTemplateRow = {
  id: string;
  organizationId?: string;
  name: string;
  kind: EmailTemplateKind;
  subject: string;
  bodyHtml: string;
  createdAt: Date;
  updatedAt: Date;
};

export function toCustomEmailTemplate(row: EmailTemplateRow): EmailTemplate {
  return {
    id: row.id,
    source: "custom",
    kind: row.kind,
    name: row.name,
    subject: row.subject,
    bodyHtml: row.bodyHtml,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
