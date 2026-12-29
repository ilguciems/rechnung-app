import type { EmailTemplate } from "./types";

/**
 * Dialog order for one purpose: the default template first, the rest after it
 * in the order they arrived. Hidden templates are dropped.
 */
export function orderEmailTemplatesForKind(
  templates: readonly EmailTemplate[],
): EmailTemplate[] {
  const visible = templates.filter((template) => !template.hidden);
  const defaultIndex = visible.findIndex((template) => template.isDefault);
  if (defaultIndex <= 0) return visible;
  const preferred = visible[defaultIndex];
  return [
    preferred,
    ...visible.slice(0, defaultIndex),
    ...visible.slice(defaultIndex + 1),
  ];
}
