-- The snapshot froze the seller without the contact point, although an
-- XRechnung cannot be issued without it (BR-DE-5 / BT-41) and the e-invoice is
-- rendered from the frozen data, not from the current company.

ALTER TABLE "company_snapshot" ADD COLUMN "contactPoint" TEXT;

-- Snapshots written before the column existed carry no value of their own, and
-- the invoices pointing at them are immutable, so they would never gain one.
-- Filling them from the current company is safe here because the contact point
-- has never been printed on a document - unlike the fields that were frozen
-- precisely so that they could not drift.
UPDATE "company_snapshot" AS snapshot
SET "contactPoint" = company."contactPoint"
FROM "company"
WHERE company."id" = snapshot."companyId"
  AND snapshot."contactPoint" IS NULL;
