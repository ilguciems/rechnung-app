import { htmlToText } from "./html-to-text";
import { wrapEmailHtml } from "./layout";
import { sanitizeEmailHtml } from "./sanitize";

/**
 * Turn the editor's HTML into the two e-mail parts: a sanitized HTML document
 * for HtmlPart and a plain-text fallback for TextPart.
 */
export function prepareEmailForSend({
  subject,
  html,
}: {
  subject: string;
  html: string;
}) {
  const bodyHtml = sanitizeEmailHtml(html);
  return {
    bodyHtml,
    html: bodyHtml ? wrapEmailHtml(bodyHtml, subject) : "",
    text: htmlToText(bodyHtml),
  };
}
