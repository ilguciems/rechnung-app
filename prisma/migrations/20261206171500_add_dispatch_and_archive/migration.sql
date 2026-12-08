-- CreateEnum
CREATE TYPE "ArchivedDocument" AS ENUM ('INVOICE', 'STORNO', 'REMINDER_1', 'REMINDER_2', 'REMINDER_3');

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "dispatchChannel" "DeliveryMethod",
ADD COLUMN     "dispatchedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "document_archive" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "documentType" "ArchivedDocument" NOT NULL,
    "bytes" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_archive_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_archive_invoiceId_documentType_key" ON "document_archive"("invoiceId", "documentType");

-- CreateIndex
CREATE INDEX "invoice_companyId_deliveryMethod_dispatchedAt_idx" ON "invoice"("companyId", "deliveryMethod", "dispatchedAt");

-- AddForeignKey
ALTER TABLE "document_archive" ADD CONSTRAINT "document_archive_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: an already sent document counts as dispatched. `invoiceSentAt` is
-- overwritten on every email send, so for email invoices this is the last send
-- rather than the first one — the best value available.
UPDATE "invoice"
SET "dispatchedAt" = "invoiceSentAt",
    "dispatchChannel" = "deliveryMethod"
WHERE "invoiceSentAt" IS NOT NULL;
