export type DispatchChannel = "EMAIL" | "POST";

export type DispatchPlan = {
  /** How this document goes out (or went out, once dispatched). */
  channel: DispatchChannel;
  /** A PDF download in this state is the dispatch and has to freeze the document. */
  dispatchesOnDownload: boolean;
};

type DispatchableInvoice = {
  deliveryMethod: DispatchChannel;
  dispatchedAt: Date | string | null;
  dispatchChannel: DispatchChannel | null;
  customerEmail: string | null;
};

/**
 * Resolves the channel actually available for an invoice. `deliveryMethod` is the
 * plan from creation and is never rewritten; once `dispatchedAt` is set, the
 * recorded channel is history. Before that, a planned email falls back to print
 * whenever email cannot be used right now.
 */
export function resolveDispatchPlan(
  invoice: DispatchableInvoice,
  { emailAvailable }: { emailAvailable: boolean },
): DispatchPlan {
  if (invoice.dispatchedAt && invoice.dispatchChannel) {
    return { channel: invoice.dispatchChannel, dispatchesOnDownload: false };
  }

  if (
    invoice.deliveryMethod === "EMAIL" &&
    emailAvailable &&
    invoice.customerEmail
  ) {
    return { channel: "EMAIL", dispatchesOnDownload: false };
  }

  return { channel: "POST", dispatchesOnDownload: true };
}
