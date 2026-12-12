import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { type PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import { getSrgbProfile, SRGB_PROFILE_NAME } from "./srgb-profile";

const PRODUCER = "rechnung-app";
const CREATOR = "rechnung-app";
const xmpDate = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * pdf-lib checks bytes with `instanceof Uint8Array`, so the view has to come
 * from the same realm as the library. Node's zlib and TextEncoder hand out
 * their own; copying into a fresh array normalises that.
 */
const toPdfBytes = (bytes: Uint8Array): Uint8Array => new Uint8Array(bytes);

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * An sRGB destination profile, so the uncalibrated `/DeviceRGB` colours our
 * renderer draws become conformant. One OutputIntent clears both of the colour
 * rules veraPDF reports — the plain DeviceRGB one and the transparency one.
 */
function addOutputIntent(pdfDoc: PDFDocument): void {
  const context = pdfDoc.context;

  if (pdfDoc.catalog.get(PDFName.of("OutputIntents"))) return;

  const iccProfile = context.stream(toPdfBytes(deflateSync(getSrgbProfile())), {
    N: 3,
    Alternate: PDFName.of("DeviceRGB"),
    Filter: PDFName.of("FlateDecode"),
  });

  const outputIntent = context.obj({
    Type: PDFName.of("OutputIntent"),
    S: PDFName.of("GTS_PDFA1"),
    OutputConditionIdentifier: PDFString.of(SRGB_PROFILE_NAME),
    Info: PDFString.of(SRGB_PROFILE_NAME),
    DestOutputProfile: context.register(iccProfile),
  });

  pdfDoc.catalog.set(
    PDFName.of("OutputIntents"),
    context.obj([context.register(outputIntent)]),
  );
}

/**
 * The XMP packet is where a reader looks for the conformance claim; the
 * `pdfaid` namespace is the claim itself. Every value mirrors the info
 * dictionary we set right before, because PDF/A checks the two for agreement.
 */
function addMetadata(
  pdfDoc: PDFDocument,
  { title, createdAt }: { title: string; createdAt: Date },
): void {
  const date = xmpDate(createdAt);
  const packet = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
   <pdfaid:part>3</pdfaid:part>
   <pdfaid:conformance>B</pdfaid:conformance>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>${CREATOR}</rdf:li></rdf:Seq></dc:creator>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <xmp:CreatorTool>${CREATOR}</xmp:CreatorTool>
   <xmp:CreateDate>${date}</xmp:CreateDate>
   <xmp:ModifyDate>${date}</xmp:ModifyDate>
   <xmp:MetadataDate>${date}</xmp:MetadataDate>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdf:Producer>${PRODUCER}</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const stream = pdfDoc.context.stream(
    toPdfBytes(new TextEncoder().encode(packet)),
    {
      Type: PDFName.of("Metadata"),
      Subtype: PDFName.of("XML"),
    },
  );

  pdfDoc.catalog.set(PDFName.of("Metadata"), pdfDoc.context.register(stream));
}

/**
 * The trailer needs a file identifier. Derived from the document identity
 * rather than random, so re-rendering the same invoice stays reproducible.
 */
function setFileIdentifier(pdfDoc: PDFDocument, seed: string): void {
  const hex = createHash("md5").update(seed).digest("hex").toUpperCase();
  const identifier = PDFHexString.of(hex);

  pdfDoc.context.trailerInfo.ID = pdfDoc.context.obj([identifier, identifier]);
}

/**
 * Turns the document into a PDF/A-3B file: the conformance claim, the colour
 * profile that claim promises and the file identifier the standard requires.
 *
 * Called from every generator before saving, so an archived document and the
 * same document rendered years later declare the same thing. Everything else
 * about the page — the text, the layout, the fonts — is untouched.
 */
export function markAsPdfA3(
  pdfDoc: PDFDocument,
  { title, createdAt }: { title: string; createdAt: Date },
): void {
  pdfDoc.setTitle(title);
  pdfDoc.setProducer(PRODUCER);
  pdfDoc.setCreator(CREATOR);
  pdfDoc.setCreationDate(createdAt);
  pdfDoc.setModificationDate(createdAt);

  addOutputIntent(pdfDoc);
  addMetadata(pdfDoc, { title, createdAt });
  setFileIdentifier(pdfDoc, `${title}|${createdAt.toISOString()}`);
}
