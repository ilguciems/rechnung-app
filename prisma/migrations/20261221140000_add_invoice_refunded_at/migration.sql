-- Phase 11: bookkeeping only. The day the money of a storno was paid back; it
-- decides the §17 correction period (UStAE 17.1 Abs. 2 S. 3) and never changes
-- the archived PDF or the XML. Nullable on purpose: existing rows have no
-- refund recorded, and not every storno follows a paid invoice.
ALTER TABLE "invoice" ADD COLUMN "refundedAt" DATE;
