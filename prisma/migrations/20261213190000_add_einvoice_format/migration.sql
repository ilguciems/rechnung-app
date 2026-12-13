-- Phase 7b: the dispatch format. `HYBRID` (the ZUGFeRD file alone) is what every
-- document has been so far, so the default leaves existing behaviour untouched;
-- `BOTH` adds the same XML as a separate attachment for recipients whose system
-- imports XML. Frozen per document in the snapshot.
CREATE TYPE "EInvoiceFormat" AS ENUM ('HYBRID', 'BOTH');

ALTER TABLE "company" ADD COLUMN "eInvoiceFormat" "EInvoiceFormat" NOT NULL DEFAULT 'HYBRID';
ALTER TABLE "company_snapshot" ADD COLUMN "eInvoiceFormat" "EInvoiceFormat" NOT NULL DEFAULT 'HYBRID';
