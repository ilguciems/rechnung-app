-- An address needs a second line: "Hinterhaus 2", "c/o Buchhaltung", "Aufgang B".
-- EN 16931 has it as BT-36 (seller) and BT-51 (buyer), both optional.
--
-- The field takes part in the customer identity like every other address field,
-- so normalizedKey is recomputed here: without it the next invoice for an
-- existing customer would hash to a different key and create a duplicate with a
-- fresh customer number. The expression must stay identical to customerKey().

ALTER TABLE "company" ADD COLUMN "addressSupplement" TEXT;
ALTER TABLE "company_snapshot" ADD COLUMN "addressSupplement" TEXT;
ALTER TABLE "customer" ADD COLUMN "addressSupplement" TEXT;
ALTER TABLE "invoice" ADD COLUMN "customerAddressSupplement" TEXT;

UPDATE "customer" SET "normalizedKey" = md5(concat_ws('|',
  lower(regexp_replace(btrim("name"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("street"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("houseNumber"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim(coalesce("addressSupplement", '')), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("zipCode"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("city"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("country"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim(coalesce("email", '')), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim(coalesce("phone", '')), '\s+', ' ', 'g'))
));
