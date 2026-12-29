"use client";

import { wrapEmailHtml } from "@/lib/email-templates";

/**
 * Renders the mail as the recipient's client would. `bodyHtml` can be the raw
 * editor value (including pasted HTML), so the iframe keeps `sandbox=""`: no
 * scripts, forms or navigation. The send route sanitizes the real mail.
 */
export function EmailPreview({
  subject,
  bodyHtml,
  title,
}: {
  subject: string;
  bodyHtml: string;
  title: string;
}) {
  return (
    <iframe
      title={title}
      sandbox=""
      srcDoc={wrapEmailHtml(bodyHtml, subject)}
      className="h-[28rem] w-full rounded-lg border border-gray-200 bg-white dark:border-gray-700"
    />
  );
}
