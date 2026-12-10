import fs from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import type { PDFDocument, PDFFont } from "pdf-lib";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");

let cached: { regular: Uint8Array; bold: Uint8Array } | null = null;

function loadFontFiles(): { regular: Uint8Array; bold: Uint8Array } {
  if (!cached) {
    cached = {
      regular: fs.readFileSync(
        path.join(FONT_DIR, "LiberationSans-Regular.ttf"),
      ),
      bold: fs.readFileSync(path.join(FONT_DIR, "LiberationSans-Bold.ttf")),
    };
  }

  return cached;
}

/**
 * Embeds the document fonts.
 *
 * Real TrueType files rather than the standard PDF fonts, because PDF/A — and
 * with it ZUGFeRD — requires every font to be embedded; the standard 14 are
 * never embedded and the file would only claim conformance. Liberation Sans is
 * metric-compatible with Helvetica, so line breaks and column widths stay as
 * they are. Subsetting keeps only the glyphs the document uses.
 *
 * The font choice is not cosmetic: pdf-lib's subsetter produces broken output
 * for some TTFs (Arimo from Google Fonts among them — the text loses most of its
 * glyphs). Always render a sample and look at it before swapping these files.
 */
export async function embedDocumentFonts(
  pdfDoc: PDFDocument,
): Promise<{ font: PDFFont; boldFont: PDFFont }> {
  pdfDoc.registerFontkit(fontkit);

  const { regular, bold } = loadFontFiles();
  const [font, boldFont] = await Promise.all([
    pdfDoc.embedFont(regular, { subset: true }),
    pdfDoc.embedFont(bold, { subset: true }),
  ]);

  return { font, boldFont };
}
