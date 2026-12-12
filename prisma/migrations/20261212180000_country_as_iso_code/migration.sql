-- Countries move from a hand-typed German name to ISO 3166-1 alpha-2.
--
-- Every row in every table carried "Deutschland", which is why the conversion
-- below can be exhaustive and why the guard at the end is allowed to be
-- absolute: a value that is still not a code would be a silent error in an
-- e-invoice, so the migration stops instead of storing it.
--
-- The customer identity is an md5 over the address fields including the
-- country (lib/customer-key.ts), so converting the column without recomputing
-- normalizedKey would make the next invoice for an existing customer hash to a
-- different key and create a duplicate customer with a fresh customer number.

UPDATE "company" SET "country" = CASE lower(btrim("country"))
  WHEN 'deutschland' THEN 'DE'
  WHEN 'germany' THEN 'DE'
  WHEN 'de' THEN 'DE'
  WHEN 'österreich' THEN 'AT'
  WHEN 'oesterreich' THEN 'AT'
  WHEN 'austria' THEN 'AT'
  WHEN 'at' THEN 'AT'
  WHEN 'schweiz' THEN 'CH'
  WHEN 'switzerland' THEN 'CH'
  WHEN 'ch' THEN 'CH'
  ELSE "country"
END;

UPDATE "company_snapshot" SET "country" = CASE lower(btrim("country"))
  WHEN 'deutschland' THEN 'DE'
  WHEN 'germany' THEN 'DE'
  WHEN 'de' THEN 'DE'
  WHEN 'österreich' THEN 'AT'
  WHEN 'oesterreich' THEN 'AT'
  WHEN 'austria' THEN 'AT'
  WHEN 'at' THEN 'AT'
  WHEN 'schweiz' THEN 'CH'
  WHEN 'switzerland' THEN 'CH'
  WHEN 'ch' THEN 'CH'
  ELSE "country"
END;

UPDATE "customer" SET "country" = CASE lower(btrim("country"))
  WHEN 'deutschland' THEN 'DE'
  WHEN 'germany' THEN 'DE'
  WHEN 'de' THEN 'DE'
  WHEN 'österreich' THEN 'AT'
  WHEN 'oesterreich' THEN 'AT'
  WHEN 'austria' THEN 'AT'
  WHEN 'at' THEN 'AT'
  WHEN 'schweiz' THEN 'CH'
  WHEN 'switzerland' THEN 'CH'
  WHEN 'ch' THEN 'CH'
  ELSE "country"
END;

UPDATE "invoice" SET "customerCountry" = CASE lower(btrim("customerCountry"))
  WHEN 'deutschland' THEN 'DE'
  WHEN 'germany' THEN 'DE'
  WHEN 'de' THEN 'DE'
  WHEN 'österreich' THEN 'AT'
  WHEN 'oesterreich' THEN 'AT'
  WHEN 'austria' THEN 'AT'
  WHEN 'at' THEN 'AT'
  WHEN 'schweiz' THEN 'CH'
  WHEN 'switzerland' THEN 'CH'
  WHEN 'ch' THEN 'CH'
  ELSE "customerCountry"
END;

-- Same expression as customerKey(): trim, collapse whitespace, lowercase, the
-- eight fields joined with "|" and hashed with md5. Nullable fields collapse to
-- an empty segment, exactly like the empty string in JavaScript.
UPDATE "customer" SET "normalizedKey" = md5(concat_ws('|',
  lower(regexp_replace(btrim("name"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("street"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("houseNumber"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("zipCode"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("city"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim("country"), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim(coalesce("email", '')), '\s+', ' ', 'g')),
  lower(regexp_replace(btrim(coalesce("phone", '')), '\s+', ' ', 'g'))
));

ALTER TABLE "company" ALTER COLUMN "country" SET DEFAULT 'DE';
ALTER TABLE "customer" ALTER COLUMN "country" SET DEFAULT 'DE';
ALTER TABLE "invoice" ALTER COLUMN "customerCountry" SET DEFAULT 'DE';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "company" WHERE "country" !~ '^[A-Z]{2}$')
    OR EXISTS (SELECT 1 FROM "company_snapshot" WHERE "country" !~ '^[A-Z]{2}$')
    OR EXISTS (SELECT 1 FROM "customer" WHERE "country" !~ '^[A-Z]{2}$')
    OR EXISTS (SELECT 1 FROM "invoice" WHERE "customerCountry" !~ '^[A-Z]{2}$')
  THEN
    RAISE EXCEPTION
      'A country outside ISO 3166-1 alpha-2 survived the conversion; extend the CASE mapping before deploying';
  END IF;
END $$;
