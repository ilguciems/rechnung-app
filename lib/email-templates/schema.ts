import { z } from "zod";
import { unknownEmailTokens } from "./render";
import { EMAIL_TEMPLATE_KINDS } from "./types";

const subjectField = z
  .string()
  .trim()
  .min(1, "Betreff erforderlich")
  .max(200, "Betreff ist zu lang")
  .refine(
    (value) => !/[\r\n]/.test(value),
    "Betreff enthält ungültige Zeichen",
  );

export const emailSchema = z.object({
  to: z.email("Ungültige E-Mail-Adresse"),
  subject: subjectField,
  html: z
    .string()
    .trim()
    .min(1, "Nachricht erforderlich")
    .max(100_000, "Nachricht ist zu lang"),
});

export type EmailFormValues = z.infer<typeof emailSchema>;

export const emailTemplateInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name ist erforderlich")
      .max(80, "Name ist zu lang"),
    kind: z.enum(EMAIL_TEMPLATE_KINDS),
    subject: subjectField,
    bodyHtml: z
      .string()
      .trim()
      .min(1, "Nachricht erforderlich")
      .max(100_000, "Nachricht ist zu lang"),
  })
  .superRefine((value, ctx) => {
    const unknown = unknownEmailTokens(value.subject, value.bodyHtml);
    if (unknown.length === 0) return;
    ctx.addIssue({
      code: "custom",
      path: ["bodyHtml"],
      message: `Unbekannte Platzhalter: ${unknown.map((token) => `{{${token}}}`).join(", ")}`,
    });
  });

export type EmailTemplateFormValues = z.infer<typeof emailTemplateInputSchema>;

/** Which template the send dialog preselects and whether the built-in one is hidden. */
export const emailTemplatePreferencesSchema = z
  .object({
    kind: z.enum(EMAIL_TEMPLATE_KINDS),
    defaultTemplateId: z.string().trim().min(1).optional(),
    systemHidden: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.defaultTemplateId !== undefined || value.systemHidden !== undefined,
    { message: "Keine Änderung angegeben" },
  );

export type EmailTemplatePreferencesValues = z.infer<
  typeof emailTemplatePreferencesSchema
>;
