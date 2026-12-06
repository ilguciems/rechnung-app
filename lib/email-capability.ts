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
