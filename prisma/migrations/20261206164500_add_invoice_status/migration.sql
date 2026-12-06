-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('OPEN', 'PAID', 'ISSUED', 'CANCELLED');

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "status" "InvoiceStatus" NOT NULL DEFAULT 'OPEN';

-- Backfill: every invoice that was flagged as paid becomes PAID, the rest stays OPEN.
UPDATE "invoice" SET "status" = 'PAID' WHERE "isPaid" = true;

-- CreateIndex
CREATE INDEX "invoice_companyId_status_createdAt_idx" ON "invoice"("companyId", "status", "createdAt" DESC);
