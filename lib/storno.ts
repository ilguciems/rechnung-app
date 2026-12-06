export const formatStornoNumber = (year: number, counter: number): string =>
  `STO-${year}-${String(counter).padStart(4, "0")}`;

/**
 * Quantity still available to storno. Storno lines store a negative quantity, so
 * the remaining quantity is the original one plus everything already reversed.
 */
export function remainingQuantity(
  originalQuantity: number,
  stornoQuantities: readonly number[],
): number {
  return originalQuantity + stornoQuantities.reduce((sum, q) => sum + q, 0);
}

export type StornoQuantityCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "EMPTY"
        | "UNKNOWN_ITEM"
        | "INVALID_QUANTITY"
        | "EXCEEDS_REMAINING";
      itemId?: string;
    };

export function checkStornoQuantities({
  requested,
  originalItems,
  stornoedByItem,
}: {
  requested: readonly { itemId: string; quantity: number }[];
  originalItems: readonly { id: string; quantity: number }[];
  stornoedByItem: ReadonlyMap<string, readonly number[]>;
}): StornoQuantityCheck {
  if (requested.length === 0) return { ok: false, reason: "EMPTY" };

  const originals = new Map(originalItems.map((item) => [item.id, item]));

  for (const line of requested) {
    const original = originals.get(line.itemId);
    if (!original) {
      return { ok: false, reason: "UNKNOWN_ITEM", itemId: line.itemId };
    }
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      return { ok: false, reason: "INVALID_QUANTITY", itemId: line.itemId };
    }

    const remaining = remainingQuantity(
      original.quantity,
      stornoedByItem.get(line.itemId) ?? [],
    );
    if (line.quantity > remaining) {
      return { ok: false, reason: "EXCEEDS_REMAINING", itemId: line.itemId };
    }
  }

  return { ok: true };
}
