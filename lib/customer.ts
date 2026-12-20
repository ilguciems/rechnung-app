import { Prisma } from "@/app/generated/prisma/client";
import { type CustomerAddress, customerKey } from "@/lib/customer-key";
import { prisma } from "@/lib/prisma-client";
import { normalizeVatId } from "@/lib/vat-id";

export type CustomerTraits = {
  isBusiness?: boolean;
  /**
   * BT-49: the buyer's electronic address. `undefined` leaves the master as it
   * is (a caller that does not know the field), empty string clears it.
   */
  electronicAddress?: string | null;
  /** BT-49-1: EAS scheme for the electronic address (EM, 0204, 0088). */
  electronicAddressScheme?: string | null;
  /**
   * BT-29: the supplier number this customer assigned ("Lieferantennummer").
   * `undefined` leaves the master as it is, empty string clears it.
   */
  sellerIdentifier?: string | null;
  /**
   * BT-48: the buyer's VAT identifier. `undefined` leaves the master as it is,
   * empty string clears it.
   */
  vatId?: string | null;
};

/**
 * Finds the customer for an address or creates it with the next customer
 * number of the company. The unique key on the address aborts one of two
 * concurrent inserts, so the loser retries and picks up the created row.
 */
export async function resolveCustomer(
  companyId: string,
  address: CustomerAddress,
  traits: CustomerTraits = {},
) {
  const normalizedKey = customerKey(address);
  const where = { companyId_normalizedKey: { companyId, normalizedKey } };
  const isBusiness = traits.isBusiness ?? true;
  const electronicAddress =
    traits.electronicAddress === undefined
      ? undefined
      : traits.electronicAddress?.trim() || null;
  const electronicAddressScheme =
    electronicAddress === undefined
      ? undefined
      : electronicAddress
        ? traits.electronicAddressScheme?.trim() || null
        : null;
  const sellerIdentifier =
    traits.sellerIdentifier === undefined
      ? undefined
      : traits.sellerIdentifier?.trim() || null;
  const vatId =
    traits.vatId === undefined
      ? undefined
      : normalizeVatId(traits.vatId) || null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await prisma.customer.findUnique({
      where,
      select: {
        id: true,
        customerNumber: true,
        isBusiness: true,
        electronicAddress: true,
        electronicAddressScheme: true,
        sellerIdentifier: true,
        vatId: true,
      },
    });

    if (existing) {
      // The invoice form is where a customer is classified; a corrected checkbox
      // reaches the master too, so the next autocomplete offers the new status.
      const changes: Prisma.CustomerUpdateInput = {};

      if (existing.isBusiness !== isBusiness) {
        changes.isBusiness = isBusiness;
      }

      if (
        electronicAddress !== undefined &&
        existing.electronicAddress !== electronicAddress
      ) {
        changes.electronicAddress = electronicAddress;
      }

      if (
        electronicAddressScheme !== undefined &&
        existing.electronicAddressScheme !== electronicAddressScheme
      ) {
        changes.electronicAddressScheme = electronicAddressScheme;
      }

      if (
        sellerIdentifier !== undefined &&
        existing.sellerIdentifier !== sellerIdentifier
      ) {
        changes.sellerIdentifier = sellerIdentifier;
      }

      if (vatId !== undefined && existing.vatId !== vatId) {
        changes.vatId = vatId;
      }

      if (Object.keys(changes).length > 0) {
        await prisma.customer.update({
          where: { id: existing.id },
          data: changes,
        });
      }

      return { id: existing.id, customerNumber: existing.customerNumber };
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const company = await tx.company.update({
          where: { id: companyId },
          data: { lastCustomerNumber: { increment: 1 } },
          select: { lastCustomerNumber: true },
        });

        return await tx.customer.create({
          data: {
            companyId,
            normalizedKey,
            customerNumber: `KND-${String(company.lastCustomerNumber).padStart(4, "0")}`,
            name: address.name.trim(),
            street: address.street.trim(),
            houseNumber: address.houseNumber.trim(),
            addressSupplement: address.addressSupplement?.trim() || null,
            zipCode: address.zipCode.trim(),
            city: address.city.trim(),
            country: address.country.trim(),
            email: address.email?.trim() || null,
            phone: address.phone?.trim() || null,
            isBusiness,
            electronicAddress: electronicAddress ?? null,
            electronicAddressScheme: electronicAddressScheme ?? null,
            sellerIdentifier: sellerIdentifier ?? null,
            vatId: vatId ?? null,
          },
          select: { id: true, customerNumber: true },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        continue;
      }

      throw error;
    }
  }

  throw new Error("Could not resolve the customer for this address");
}
