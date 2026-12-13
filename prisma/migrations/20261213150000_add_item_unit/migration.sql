-- BT-130: the unit a position is billed in, as a UN/ECE Recommendation 20 code
-- ("C62" piece, "HUR" hour, "DAY" day, "LS" lump sum). An e-invoice needs it;
-- until now every position was silently sent as a piece.
--
-- Deliberately no backfill: a historical row does not say which unit it meant,
-- and guessing would rewrite what a document said. The mapper falls back to the
-- piece for e-invoices, the page prints a bare quantity for these rows, exactly
-- as the archived documents do.

ALTER TABLE "item" ADD COLUMN "unitCode" TEXT;
