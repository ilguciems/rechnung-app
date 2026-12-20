-- Phase 10 — reverse charge (§13b UStG): the buyer's VAT identifier (BT-48) as
-- a customer trait and frozen on the invoice, plus the per-document tax
-- treatment. The enum defaults to STANDARD, so every existing row keeps the
-- arithmetic and the documents it already produced.
CREATE TYPE "TaxTreatment" AS ENUM ('STANDARD', 'REVERSE_CHARGE');

ALTER TABLE "customer" ADD COLUMN "vatId" TEXT;
ALTER TABLE "invoice" ADD COLUMN "customerVatId" TEXT;
ALTER TABLE "invoice" ADD COLUMN "taxTreatment" "TaxTreatment" NOT NULL DEFAULT 'STANDARD';
