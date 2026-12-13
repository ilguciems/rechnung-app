-- Phase 7 rollout switch. Off by default: existing documents stay plain PDFs and
-- only invoices issued after the user turns it on become e-invoices. No backfill
-- on purpose — a document that was archived as a plain PDF keeps that original.
ALTER TABLE "company" ADD COLUMN "eInvoiceEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "company_snapshot" ADD COLUMN "eInvoiceEnabled" BOOLEAN NOT NULL DEFAULT false;
