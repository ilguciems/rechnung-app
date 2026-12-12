import {
  type PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFRawStream,
} from "pdf-lib";
import { markAsPdfA3 } from "../pdf/pdfa";
import { getSrgbProfile } from "../pdf/srgb-profile";

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

describe("getSrgbProfile", () => {
  const profile = getSrgbProfile();
  const view = new DataView(
    profile.buffer,
    profile.byteOffset,
    profile.byteLength,
  );

  it("is a matrix profile for the RGB colour space", () => {
    expect(latin1(profile.slice(36, 40))).toBe("acsp");
    expect(latin1(profile.slice(12, 16))).toBe("mntr");
    expect(latin1(profile.slice(16, 20))).toBe("RGB ");
    expect(latin1(profile.slice(20, 24))).toBe("XYZ ");
    expect(view.getUint32(0)).toBe(profile.length);
    expect(view.getUint32(8)).toBe(0x0210_0000);
  });

  it("carries the nine tags a matrix profile requires", () => {
    const count = view.getUint32(128);
    const signatures = Array.from({ length: count }, (_, index) =>
      latin1(profile.slice(132 + index * 12, 136 + index * 12)),
    );

    expect(signatures).toEqual([
      "bTRC",
      "bXYZ",
      "cprt",
      "desc",
      "gTRC",
      "gXYZ",
      "rTRC",
      "rXYZ",
      "wtpt",
    ]);
  });

  it("stores the shared tone curve once", () => {
    const offsets = new Map<string, number>();

    for (let index = 0; index < view.getUint32(128); index++) {
      const entry = 132 + index * 12;
      offsets.set(
        latin1(profile.slice(entry, entry + 4)),
        view.getUint32(entry + 4),
      );
    }

    expect(offsets.get("rTRC")).toBe(offsets.get("gTRC"));
    expect(offsets.get("gTRC")).toBe(offsets.get("bTRC"));
    expect(offsets.get("rXYZ")).not.toBe(offsets.get("gXYZ"));
  });

  it("keeps every tag inside the profile and 4-byte aligned", () => {
    for (let index = 0; index < view.getUint32(128); index++) {
      const entry = 132 + index * 12;
      const offset = view.getUint32(entry + 4);
      const size = view.getUint32(entry + 8);

      expect(offset % 4).toBe(0);
      expect(offset + size).toBeLessThanOrEqual(profile.length);
    }
  });
});

describe("markAsPdfA3", () => {
  const createdAt = new Date("2026-01-02T09:00:00Z");

  const render = async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([600, 800]);
    markAsPdfA3(pdfDoc, { title: "Rechnung Nr. INV-2026-0001", createdAt });

    return pdfDoc;
  };

  it("declares PDF/A-3B in the XMP packet", async () => {
    const pdfDoc = await render();
    const metadata = pdfDoc.context.lookup(
      pdfDoc.catalog.get(PDFName.of("Metadata")),
    ) as PDFRawStream;
    const xmp = new TextDecoder().decode(metadata.contents);

    expect(xmp).toContain("<pdfaid:part>3</pdfaid:part>");
    expect(xmp).toContain("<pdfaid:conformance>B</pdfaid:conformance>");
    expect(xmp).toContain("<dc:title>");
    expect(xmp).toContain("Rechnung Nr. INV-2026-0001");
  });

  it("mirrors the info dictionary in the XMP packet", async () => {
    const pdfDoc = await render();
    const metadata = pdfDoc.context.lookup(
      pdfDoc.catalog.get(PDFName.of("Metadata")),
    ) as PDFRawStream;
    const xmp = new TextDecoder().decode(metadata.contents);

    expect(pdfDoc.getTitle()).toBe("Rechnung Nr. INV-2026-0001");
    expect(xmp).toContain(
      "<xmp:CreateDate>2026-01-02T09:00:00Z</xmp:CreateDate>",
    );
    expect(xmp).toContain(
      "<xmp:ModifyDate>2026-01-02T09:00:00Z</xmp:ModifyDate>",
    );
    expect(xmp).toContain("<dc:creator><rdf:Seq><rdf:li>rechnung-app</rdf:li>");
  });

  it("attaches an sRGB output intent", async () => {
    const pdfDoc = await render();
    const intents = pdfDoc.context.lookup(
      pdfDoc.catalog.get(PDFName.of("OutputIntents")),
    ) as PDFArray;
    const intent = pdfDoc.context.lookup(intents.get(0));

    expect(intents.size()).toBe(1);
    expect(intent).toBeInstanceOf(PDFDict);

    const dict = intent as PDFDict;

    expect(dict.get(PDFName.of("S"))?.toString()).toBe("/GTS_PDFA1");
    expect(dict.get(PDFName.of("OutputConditionIdentifier"))?.toString()).toBe(
      "(sRGB IEC61966-2.1)",
    );

    const profile = pdfDoc.context.lookup(
      dict.get(PDFName.of("DestOutputProfile")),
    ) as PDFRawStream;

    expect(profile.dict.get(PDFName.of("N"))?.toString()).toBe("3");
    expect(profile.dict.get(PDFName.of("Filter"))?.toString()).toBe(
      "/FlateDecode",
    );
  });

  it("writes the same file identifier twice, as the standard wants", async () => {
    const pdfDoc = await render();
    const identifier = pdfDoc.context.lookup(
      pdfDoc.context.trailerInfo.ID,
    ) as PDFArray;

    expect(identifier.size()).toBe(2);
    expect(identifier.get(0).toString()).toBe(identifier.get(1).toString());
    expect(identifier.get(0).toString()).toMatch(/^<[0-9A-F]{32}>$/);
  });

  it("is safe to run twice", async () => {
    const pdfDoc = await render();
    markAsPdfA3(pdfDoc, { title: "Zweiter Lauf", createdAt });

    const intents = pdfDoc.context.lookup(
      pdfDoc.catalog.get(PDFName.of("OutputIntents")),
    ) as PDFArray;

    expect(intents.size()).toBe(1);
  });
});
