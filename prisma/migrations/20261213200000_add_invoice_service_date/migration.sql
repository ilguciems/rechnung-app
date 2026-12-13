-- BT-72, the date the goods or services were delivered. Nullable on purpose: an
-- invoice that leaves it empty says "same day as the invoice date", which is what
-- every document has claimed so far.
ALTER TABLE "invoice" ADD COLUMN "serviceDate" DATE;
