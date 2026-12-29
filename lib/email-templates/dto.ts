import { SYSTEM_EMAIL_TEMPLATES } from "./system";
import {
  EMAIL_TEMPLATE_KINDS,
  type EmailTemplate,
  type EmailTemplateKind,
} from "./types";

export type EmailTemplateRow = {
  id: string;
  organizationId?: string;
  name: string;
  kind: EmailTemplateKind;
  subject: string;
  bodyHtml: string;
  isDefault?: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type EmailTemplateKindSettingRow = {
  kind: EmailTemplateKind;
  systemHidden: boolean;
};

export function toCustomEmailTemplate(row: EmailTemplateRow): EmailTemplate {
  return {
    id: row.id,
    source: "custom",
    kind: row.kind,
    name: row.name,
    subject: row.subject,
    bodyHtml: row.bodyHtml,
    isDefault: Boolean(row.isDefault),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Builds the API list: built-in templates first, then the organization's own.
 * Each entry carries the effective state of its purpose — exactly one template
 * per kind is the default (a flagged custom template, otherwise the built-in
 * one while visible, otherwise the first custom template), and a built-in
 * template is hidden only while custom templates exist.
 */
export function toEmailTemplateList(
  rows: EmailTemplateRow[],
  settings: EmailTemplateKindSettingRow[],
): EmailTemplate[] {
  const hiddenKinds = new Set(
    settings
      .filter((setting) => setting.systemHidden)
      .map((setting) => setting.kind),
  );
  const custom = rows.map(toCustomEmailTemplate);
  const system: EmailTemplate[] = [];
  const customWithState: EmailTemplate[] = [];

  for (const kind of EMAIL_TEMPLATE_KINDS) {
    const builtIn = SYSTEM_EMAIL_TEMPLATES.filter(
      (template) => template.kind === kind,
    );
    const own = custom.filter((template) => template.kind === kind);
    const hidden = hiddenKinds.has(kind) && own.length > 0;
    const defaultId =
      own.find((template) => template.isDefault)?.id ??
      (!hidden ? builtIn[0]?.id : own[0]?.id);

    for (const template of builtIn) {
      system.push({
        ...template,
        hidden,
        isDefault: template.id === defaultId,
      });
    }
    for (const template of own) {
      customWithState.push({
        ...template,
        isDefault: template.id === defaultId,
      });
    }
  }

  return [...system, ...customWithState];
}
