import { InvoiceService } from "@e-invoice-eu/core";
import {
  toEngineInvoice,
  XRECHNUNG_FORMATS,
  type XRechnungFormat,
} from "./to-engine";
import type { EInvoiceDocument } from "./types";

/**
 * Serializes the semantic model as an XRechnung 3.0 document.
 *
 * The engine is wrapped instead of called from the route so the logger and the
 * output type live in one place: a warning from the serializer is a packaging
 * issue, not something the caller can act on.
 */
export async function renderXRechnung(
  document: EInvoiceDocument,
  format: XRechnungFormat = "xrechnung",
): Promise<string> {
  const service = new InvoiceService({
    log: () => {},
    warn: (message) => console.warn("[e-invoice]", message),
    error: (message) => console.error("[e-invoice]", message),
  });

  const output = await service.generate(toEngineInvoice(document), {
    format: XRECHNUNG_FORMATS[format],
    lang: "de",
  });

  if (typeof output !== "string") {
    throw new Error("The XRechnung serializer returned a PDF, not XML");
  }

  return output;
}
