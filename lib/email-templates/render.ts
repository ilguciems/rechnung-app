import { EMAIL_TEMPLATE_TOKENS, type EmailTemplateVariables } from "./types";

const TOKEN_PATTERN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function variablesOf(
  variables: EmailTemplateVariables,
): Record<string, string> {
  return variables as Record<string, string>;
}

/** Replace tokens with plain values; newlines are flattened for e-mail headers. */
export function renderEmailSubject(
  template: string,
  variables: EmailTemplateVariables,
): string {
  const vars = variablesOf(variables);
  return template
    .replace(TOKEN_PATTERN, (match, token: string) => {
      if (!Object.hasOwn(vars, token)) return match;
      return vars[token];
    })
    .replace(/[\r\n]+/g, " ");
}

/** Replace tokens in an HTML fragment; values are escaped for HTML text context. */
export function renderEmailHtml(
  template: string,
  variables: EmailTemplateVariables,
): string {
  const vars = variablesOf(variables);
  return template.replace(TOKEN_PATTERN, (match, token: string) => {
    if (!Object.hasOwn(vars, token)) return match;
    return escapeHtml(vars[token]);
  });
}

export function renderEmailTemplate(
  template: { subject: string; bodyHtml: string },
  variables: EmailTemplateVariables,
): { subject: string; bodyHtml: string } {
  return {
    subject: renderEmailSubject(template.subject, variables),
    bodyHtml: renderEmailHtml(template.bodyHtml, variables),
  };
}

/** Tokens used in a template that are not part of the supported vocabulary. */
export function unknownEmailTokens(
  subject: string,
  bodyHtml: string,
): string[] {
  const known = new Set<string>(EMAIL_TEMPLATE_TOKENS);
  const unknown = new Set<string>();
  for (const source of [subject, bodyHtml]) {
    for (const match of source.matchAll(TOKEN_PATTERN)) {
      if (!known.has(match[1])) unknown.add(match[1]);
    }
  }
  return [...unknown];
}
