import { createHash } from "node:crypto";
import type { ArchivedDocument, Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma-client";

/**
 * Either the client or an interactive transaction. Dispatch paths pass their
 * transaction: the advisory lock and the invoice row share lock live there, and
 * writing through a second connection would wait on those locks until the
 * transaction times out.
 */
type ArchiveClient = Pick<
  Prisma.TransactionClient,
  "documentArchive" | "invoice"
>;

export const sha256 = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

export async function getArchivedDocument(
  invoiceId: string,
  documentType: ArchivedDocument,
  client: ArchiveClient = prisma,
) {
  return client.documentArchive.findUnique({
    where: { invoiceId_documentType: { invoiceId, documentType } },
    select: { bytes: true, sha256: true },
  });
}

/**
 * Stores the exact bytes of a document that left the house. Write-once: the
 * unique key plus `skipDuplicates` keeps an existing archive untouched, so a
 * second dispatch can never replace the customer's copy.
 */
export async function archiveDocument({
  invoiceId,
  documentType,
  bytes,
  client = prisma,
}: {
  invoiceId: string;
  documentType: ArchivedDocument;
  bytes: Uint8Array;
  client?: ArchiveClient;
}): Promise<string> {
  const hash = sha256(bytes);

  await client.documentArchive.createMany({
    data: [
      {
        invoiceId,
        documentType,
        bytes: new Uint8Array(bytes),
        sha256: hash,
      },
    ],
    skipDuplicates: true,
  });

  return hash;
}

/**
 * Records the first dispatch. The channel is written once; later sends only
 * refresh `lastSentAt` and the legacy `invoiceSentAt` used by existing readers.
 */
export async function markDispatched(
  invoiceId: string,
  channel: "EMAIL" | "POST",
  options: { now?: Date; client?: ArchiveClient } = {},
): Promise<void> {
  const now = options.now ?? new Date();
  const client = options.client ?? prisma;

  if (!options.client) {
    await prisma.$transaction([
      prisma.invoice.updateMany({
        where: { id: invoiceId, dispatchedAt: null },
        data: { dispatchedAt: now, dispatchChannel: channel },
      }),
      prisma.invoice.updateMany({
        where: { id: invoiceId },
        data: { invoiceSentAt: now, lastSentAt: now },
      }),
    ]);
    return;
  }

  await client.invoice.updateMany({
    where: { id: invoiceId, dispatchedAt: null },
    data: { dispatchedAt: now, dispatchChannel: channel },
  });
  await client.invoice.updateMany({
    where: { id: invoiceId },
    data: { invoiceSentAt: now, lastSentAt: now },
  });
}
