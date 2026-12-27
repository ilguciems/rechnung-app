import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma-client";

/** A second dispatch of the same invoice started while one is still running. */
export class DispatchInProgressError extends Error {
  constructor() {
    super("Invoice dispatch already in progress");
    this.name = "DispatchInProgressError";
  }
}

/**
 * Runs `work` inside one transaction that holds a Postgres advisory lock for
 * the invoice and a share lock on its row. Two dispatch paths (email, post,
 * preview download, two users clicking at once) can therefore not send or
 * archive the same document concurrently: the loser gets
 * `DispatchInProgressError` instead of a second email or a second original
 * PDF. Both locks are transaction-scoped and disappear on any error, so a
 * failed send never blocks a retry.
 */
export async function withInvoiceDispatchLock<T>(
  invoiceId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(
          hashtext('invoice-dispatch'),
          hashtext(${invoiceId}::text)
        ) AS locked
      `;

      if (!lock?.locked) {
        throw new DispatchInProgressError();
      }

      // The share lock keeps a concurrent delete-last or draft edit from
      // changing the invoice while it is being rendered and dispatched.
      await tx.$queryRaw`SELECT id FROM "invoice" WHERE id = ${invoiceId} FOR SHARE`;

      return work(tx);
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}
