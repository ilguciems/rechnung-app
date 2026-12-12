-- Two fields an XRechnung cannot be issued without.
--
-- BT-41 is the seller contact point: EN 16931 makes the whole BG-6 contact
-- group optional, XRechnung does not (BR-DE-2 / BR-DE-5), and the phone and
-- email it also asks for are already on the company.
--
-- BT-10 is the buyer's own reference - a Leitweg-ID, an order number, a cost
-- centre. It belongs to the document rather than to the customer master, so it
-- is frozen with the invoice like the rest of the buyer's data.

ALTER TABLE "company" ADD COLUMN "contactPoint" TEXT;
ALTER TABLE "invoice" ADD COLUMN "buyerReference" TEXT;
