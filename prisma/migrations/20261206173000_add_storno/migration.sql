-- CreateEnum
CREATE TYPE "InvoiceDocumentType" AS ENUM ('INVOICE', 'STORNO');

-- AlterTable
ALTER TABLE "company" ADD COLUMN     "lastStornoNumber" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "documentType" "InvoiceDocumentType" NOT NULL DEFAULT 'INVOICE',
ADD COLUMN     "stornoOfId" TEXT;

-- AlterTable
ALTER TABLE "item" ADD COLUMN     "sourceItemId" TEXT;

-- CreateIndex
CREATE INDEX "invoice_companyId_documentType_createdAt_idx" ON "invoice"("companyId", "documentType", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "invoice_stornoOfId_idx" ON "invoice"("stornoOfId");

-- CreateIndex
CREATE INDEX "item_sourceItemId_idx" ON "item"("sourceItemId");

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_stornoOfId_fkey" FOREIGN KEY ("stornoOfId") REFERENCES "invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
