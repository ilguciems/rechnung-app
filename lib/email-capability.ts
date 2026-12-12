import { prisma } from "@/lib/prisma-client";

export type EmailCapabilityReason =
  | "ENABLED"
  | "DISABLED"
  | "MISSING_KEYS"
  | "NOT_CONFIGURED";

export type EmailCapability = {
  available: boolean;
  reason: EmailCapabilityReason;
};

type MailConfig = {
  isEnabled: boolean;
  publicKeyEnc: string | null;
  privateKeyEnc: string | null;
};

/**
 * The same rule as `getEmailCapability`, for callers that already hold the
 * configuration and only need the yes/no. Kept next to it so the two cannot
 * drift: the UI decides "email is on" with this, and an invoice is refused
 * without a customer address for the same reason.
 */
export const isMailConfigured = (
  config: MailConfig | null | undefined,
): boolean =>
  Boolean(config?.isEnabled && config.publicKeyEnc && config.privateKeyEnc);

/**
 * Whether email delivery is possible right now. Evaluated per request, never
 * cached on an invoice: disabling the dispatch or deleting the keys must not
 * rewrite existing records.
 */
export async function getEmailCapability(
  organizationId: string,
): Promise<EmailCapability> {
  const config = await prisma.mailjetConfig.findUnique({
    where: { organizationId },
    select: { isEnabled: true, publicKeyEnc: true, privateKeyEnc: true },
  });

  if (!config) return { available: false, reason: "NOT_CONFIGURED" };
  if (!config.publicKeyEnc || !config.privateKeyEnc) {
    return { available: false, reason: "MISSING_KEYS" };
  }
  if (!config.isEnabled) return { available: false, reason: "DISABLED" };

  return { available: true, reason: "ENABLED" };
}
