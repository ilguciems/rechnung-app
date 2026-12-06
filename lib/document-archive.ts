import { createHash } from "node:crypto";
import type { ArchivedDocument } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma-client";

export const sha256 = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

export async function getArchivedDocument(
  invoiceId: string,
  documentType: ArchivedDocument,
) {
  return prisma.documentArchive.findUnique({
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
}: {
  invoiceId: string;
  documentType: ArchivedDocument;
  bytes: Uint8Array;
}): Promise<string> {
  const hash = sha256(bytes);

  await prisma.documentArchive.createMany({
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
  now = new Date(),
): Promise<void> {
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
}
