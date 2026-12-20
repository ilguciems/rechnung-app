-- Phase 9: the buyer's electronic address (BT-34 / BT-49 with its EAS scheme)
-- and the supplier number a buyer assigned (BT-29). Both are customer traits
-- frozen on the invoice; all nullable, so existing rows keep their fallbacks
-- (email under EM, tax number as the seller identifier).
ALTER TABLE "customer" ADD COLUMN "electronicAddress" TEXT;
ALTER TABLE "customer" ADD COLUMN "electronicAddressScheme" TEXT;
ALTER TABLE "customer" ADD COLUMN "sellerIdentifier" TEXT;
ALTER TABLE "invoice" ADD COLUMN "customerElectronicAddress" TEXT;
ALTER TABLE "invoice" ADD COLUMN "customerElectronicAddressScheme" TEXT;
ALTER TABLE "invoice" ADD COLUMN "sellerIdentifier" TEXT;
