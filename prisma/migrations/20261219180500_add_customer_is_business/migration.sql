-- Only business customers (B2B) get an e-invoice; private customers (B2C) are
-- outside the mandate (§34a UStDV). Default true: customers and invoices that
-- predate the flag keep the behaviour they had, and a private customer is an
-- explicit choice. No backfill on purpose.
ALTER TABLE "customer" ADD COLUMN "isBusiness" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "invoice" ADD COLUMN "customerIsBusiness" BOOLEAN NOT NULL DEFAULT true;

-- Default for the "Geschäftskunde (B2B)" checkbox in the invoice form. Lives on
-- the company only: a form default, not part of the frozen document.
ALTER TABLE "company" ADD COLUMN "defaultCustomerIsBusiness" BOOLEAN NOT NULL DEFAULT true;
