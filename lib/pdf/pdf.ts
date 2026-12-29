import fs from "node:fs";
import path from "node:path";
import { PDFDocument, type PDFPage, rgb } from "pdf-lib";
import type { InvoiceStatus } from "@/app/generated/prisma/client";
import { DEFAULT_COUNTRY, getCountryName } from "@/lib/countries";
import {
  REMINDER_DEADLINE_DAYS,
  REVERSE_CHARGE_NOTE,
  SMALL_BUSINESS_NOTE,
} from "@/lib/document-terms";
import { formatDate } from "@/lib/format-date";
import {
  computeInvoiceTotals,
  getItemGrossTotal,
  getItemTaxRate,
} from "@/lib/invoice-totals";
import { getDisplayCompanyName } from "@/lib/legal-form";
import type { InvoiceWithItems } from "@/lib/money";
import { getInvoicePaymentNote } from "@/lib/payment-note";
import { documentChargesVat } from "@/lib/tax-treatment";
import { unitShortLabel } from "@/lib/units";
import type { Company, Invoice } from "@/lib/zod-schema";
import { embedDocumentFonts } from "./fonts";
import {
  drawFooter,
  drawTableHeader,
  drawWrappedText,
  measureWrappedHeight,
} from "./helpers";
import { markAsPdfA3 } from "./pdfa";
import { effectiveServiceDate } from "./service-date";

export interface CreatedInvoice extends Omit<Invoice, "items" | "serviceDate"> {
  /** BT-72; null means "the day the invoice was written". */
  serviceDate?: Date | null;
  items: {
    description: string;
    quantity: number;
    /**
     * Opaque on purpose: the renderer prints whatever the row holds, so a value
     * that predates or contradicts the form's list still appears on the page
     * instead of vanishing from it.
     */
    unitCode?: string | null;
    unitPrice: number;
    taxRate?: number | null;
  }[];
  invoiceNumber: string;
  customerNumber: string | null;
  createdAt: Date;
  status: InvoiceStatus;
  documentType?: "INVOICE" | "STORNO";
  stornoOf?: { invoiceNumber: string; createdAt: Date } | null;
  firstReminderSentAt: Date | null;
  secondReminderSentAt: Date | null;
  thirdReminderSentAt: Date | null;
}

export type InvoiceRow = InvoiceWithItems;

const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const TOP_MARGIN = 60;
const FOOTER_Y = 40;
const BOTTOM_MARGIN = FOOTER_Y + 60;

/**
 * The quantity as the customer reads it: "2 Std.", or a bare "2" for rows that
 * predate the unit column. The abbreviation is what fits the 60pt column — the
 * full German word would push the price columns out of the table.
 */
const quantityWithUnit = (
  quantity: number,
  unitCode?: string | null,
): string => {
  const unit = unitShortLabel(unitCode);

  return unit ? `${quantity} ${unit}` : String(quantity);
};

export async function generateInvoicePDF(
  invoice: CreatedInvoice,
  company: Company,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const { font, boldFont } = await embedDocumentFonts(pdfDoc);

  const pages: Array<PDFPage> = [];
  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  pages.push(page);

  let y = PAGE_HEIGHT - TOP_MARGIN;

  // helper: add new page and reset y, also push to pages[]
  const addNewPage = () => {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(page);
    y = PAGE_HEIGHT - TOP_MARGIN;
  };

  // ---------------------------
  // Start drawing content (first page)
  // ---------------------------

  // logo (if exists)
  const fileName = company.logoUrl ? path.basename(company.logoUrl) : null;
  const logoPath = fileName
    ? path.join(process.cwd(), "public", "assets", fileName)
    : "";

  if (logoPath && fs.existsSync(logoPath)) {
    const logoImageBytes = fs.readFileSync(logoPath);
    const isPng = logoPath.toLowerCase().endsWith(".png");
    const logoImage = isPng
      ? await pdfDoc.embedPng(logoImageBytes)
      : await pdfDoc.embedJpg(logoImageBytes);

    const logoDims = logoImage.scale(0.25);
    page.drawImage(logoImage, {
      x: 50,
      y: y - logoDims.height + 20,
      width: logoDims.width,
      height: logoDims.height,
    });
  }

  // top: invoice number and date
  page.drawText(`Rechnungs-Nr. ${invoice.invoiceNumber}`, {
    x: 400,
    y,
    size: 9,
    font,
  });
  y -= 15;
  page.drawText(`Rechnungsdatum: ${formatDate(invoice.createdAt)}`, {
    x: 400,
    y,
    size: 9,
    font,
  });
  // BT-72 on every document: see `effectiveServiceDate` for why the page states
  // it even when the form left the field empty.
  y -= 15;
  page.drawText(
    `Leistungsdatum: ${formatDate(effectiveServiceDate(invoice))}`,
    {
      x: 400,
      y,
      size: 9,
      font,
    },
  );
  if (invoice.customerNumber) {
    y -= 15;
    page.drawText(`Kunden-Nr.: ${invoice.customerNumber}`, {
      x: 400,
      y,
      size: 9,
      font,
    });
  }

  const companyName = getDisplayCompanyName(company);

  // top: small company address and invoice address
  y -= 40;
  const countrySuffix =
    company.country === DEFAULT_COUNTRY
      ? ""
      : `, ${getCountryName(company.country)}`;
  const companyAddress = `${companyName}, ${company.street} ${
    company.houseNumber
  }, ${company.zipCode} ${company.city}${countrySuffix}`;
  y -= 40;
  page.drawText(companyAddress, { x: 50, y, size: 7, font });
  y -= 15;
  page.drawText(invoice.customerName, { x: 50, y, size: 12, font });
  y -= 15;
  page.drawText(`${invoice.customerStreet} ${invoice.customerHouseNumber}`, {
    x: 50,
    y,
    size: 12,
    font,
  });
  if (invoice.customerAddressSupplement) {
    y -= 15;
    page.drawText(invoice.customerAddressSupplement, {
      x: 50,
      y,
      size: 12,
      font,
    });
  }
  y -= 15;
  page.drawText(`${invoice.customerZipCode} ${invoice.customerCity}`, {
    x: 50,
    y,
    size: 12,
    font,
  });
  y -= 15;
  if (invoice.customerCountry !== DEFAULT_COUNTRY) {
    page.drawText(getCountryName(invoice.customerCountry), {
      x: 50,
      y,
      size: 12,
      font,
    });
  }
  if (invoice.customerVatId) {
    y -= 15;
    page.drawText(`USt-IdNr. Kunde: ${invoice.customerVatId}`, {
      x: 50,
      y,
      size: 12,
      font,
    });
  }

  y -= 70;

  const isStorno = invoice.documentType === "STORNO";

  // invoice title
  page.drawText(
    `${isStorno ? "Stornorechnung" : "Rechnung"} Nr. ${invoice.invoiceNumber}`,
    {
      x: 50,
      y,
      size: 14,
      font: boldFont,
    },
  );

  if (isStorno && invoice.stornoOf) {
    y -= 15;
    page.drawText(
      `Stornorechnung zur Rechnung ${invoice.stornoOf.invoiceNumber} vom ${formatDate(
        invoice.stornoOf.createdAt,
      )}`,
      { x: 50, y, size: 9, font },
    );
  }

  // metadata
  y -= 30;

  const paymentText = getInvoicePaymentNote(invoice);
  if (paymentText) {
    page.drawText(paymentText, { x: 50, y, size: 12, font });
  }

  // ===================
  // Table headers
  // ===================
  y -= 30;
  const startX = 50;
  const tableWidth = 500;
  const baseRowHeight = 20;

  // §13b UStG: the recipient owes the VAT, so the document shows none — the
  // same arithmetic as a company that does not charge VAT, but with its own note.
  const reverseCharge = invoice.taxTreatment === "REVERSE_CHARGE";
  const chargesVat = documentChargesVat(
    company.isSubjectToVAT,
    invoice.taxTreatment,
  );

  const headers = chargesVat
    ? ["Pos.", "Beschreibung", "Menge", "Einzelpreis", "MwSt.", "Gesamt"]
    : ["Pos.", "Beschreibung", "Menge", "Einzelpreis", "Gesamt"];

  const colWidths = chargesVat
    ? [40, 160, 60, 80, 60, 80]
    : [40, 180, 60, 100, 100];

  // draw header on the current page
  y = drawTableHeader(
    page,
    y,
    headers,
    colWidths,
    startX,
    tableWidth,
    font,
    boldFont,
  );

  // totals helpers
  const totals = computeInvoiceTotals(invoice.items, {
    isSubjectToVAT: company.isSubjectToVAT,
    taxTreatment: invoice.taxTreatment,
  });

  // ===================
  // draw items (with pagination)
  // ===================
  for (let i = 0; i < invoice.items.length; i++) {
    const item = invoice.items[i];
    // estimate required height for description column
    const descMaxWidth = colWidths[1] - 6;
    const descHeight = measureWrappedHeight(
      String(item.description || ""),
      descMaxWidth,
      font,
      11,
    );
    const rowHeightNeeded = Math.max(baseRowHeight, descHeight + 4);

    // if not enough space -> add new page and draw header there
    if (y - rowHeightNeeded < BOTTOM_MARGIN) {
      addNewPage();
      // draw table header on new page
      y = drawTableHeader(
        page,
        y,
        headers,
        colWidths,
        startX,
        tableWidth,
        font,
        boldFont,
      );
    }

    // now actually draw the row on current `page`
    let xPos = startX;
    const vatRate = getItemTaxRate(item);
    const itemTotal = getItemGrossTotal(item);

    const columns = chargesVat
      ? [
          String(i + 1),
          String(item.description ?? ""),
          quantityWithUnit(item.quantity, item.unitCode),
          `${item.unitPrice.toFixed(2)} €`,
          `${vatRate}%`,
          `${itemTotal.toFixed(2)} €`,
        ]
      : [
          String(i + 1),
          String(item.description ?? ""),
          quantityWithUnit(item.quantity, item.unitCode),
          `${item.unitPrice.toFixed(2)} €`,
          `${itemTotal.toFixed(2)} €`,
        ];

    // draw each column; for description use wrapped drawer
    let usedRowHeight = baseRowHeight;
    for (let j = 0; j < columns.length; j++) {
      if (j === 1) {
        // description column
        const drawnH = drawWrappedText(
          page,
          columns[j],
          xPos,
          y,
          colWidths[j] - 6,
          font,
          11,
        );
        usedRowHeight = Math.max(usedRowHeight, drawnH + 4);
      } else {
        page.drawText(columns[j], { x: xPos, y, size: 11, font });
      }
      xPos += colWidths[j];
    }

    // move cursor
    y -= usedRowHeight;
  }

  // ===================
  // totals area (ensure fits)
  // ===================
  if (y - 120 < BOTTOM_MARGIN) {
    // Nothing follows the totals, so the continuation page starts without the
    // table header — an orphan header above empty space reads like a bug.
    addNewPage();
  }

  y -= 20;
  if (chargesVat) {
    page.drawText(`Zwischensumme (Netto): ${totals.netTotal.toFixed(2)} €`, {
      x: 350,
      y,
      size: 12,
      font,
    });
    y -= 15;
    for (const [rateStr, vatSum] of Object.entries(totals.vatByRate)) {
      page.drawText(`MwSt. ${rateStr}%: ${vatSum.toFixed(2)} €`, {
        x: 350,
        y,
        size: 12,
        font,
      });
      y -= 15;
    }
    page.drawText(`Gesamtbetrag (Brutto): ${totals.grossTotal.toFixed(2)} €`, {
      x: 350,
      y,
      size: 14,
      font: boldFont,
      color: rgb(0, 0, 0),
    });
  } else {
    page.drawText(`Gesamt: ${totals.netTotal.toFixed(2)} €`, {
      x: 400,
      y,
      size: 14,
      font: boldFont,
      color: rgb(0, 0, 0),
    });
    y -= 30;
    page.drawText(reverseCharge ? REVERSE_CHARGE_NOTE : SMALL_BUSINESS_NOTE, {
      x: 50,
      y,
      size: 11,
      font,
    });
  }

  // final thank you
  y -= 30;
  page.drawText("Vielen Dank für Ihren Auftrag!", {
    x: 50,
    y,
    size: 12,
    font: boldFont,
  });

  // ---------------------------
  // draw footers and page numbers on ALL pages
  // ---------------------------
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    drawFooter(p, company, FOOTER_Y, font, boldFont);
    p.drawText(`Seite ${idx + 1} / ${totalPages}`, {
      x: PAGE_WIDTH - 60,
      y: FOOTER_Y - 20,
      size: 9,
      font,
    });
  });

  markAsPdfA3(pdfDoc, {
    title: `${isStorno ? "Stornorechnung" : "Rechnung"} Nr. ${invoice.invoiceNumber}`,
    createdAt: new Date(),
  });

  const pdfBytes = await pdfDoc.save();
  return new Uint8Array(pdfBytes);
}

interface MahnungOptions {
  mahngebuehr?: number;
  deadlineDays?: number;
  level?: 1 | 2 | 3;
}

export async function generateMahnungPDF(
  invoice: CreatedInvoice,
  company: Company,
  options: MahnungOptions = {},
): Promise<Uint8Array> {
  const {
    mahngebuehr = 0,
    deadlineDays = REMINDER_DEADLINE_DAYS,
    level = 1,
  } = options;

  let title = "Zahlungserinnerung";
  let introText = `uns ist aufgefallen, dass unsere Rechnung Nr. ${invoice.invoiceNumber} vom ${formatDate(invoice.createdAt)} noch nicht beglichen wurde. Sicherlich haben Sie dies in der Hektik des Alltags nur übersehen.`;

  if (level === 2) {
    title = "1. Mahnung";
    introText = `auf unsere Zahlungserinnerung zur Rechnung Nr. ${invoice.invoiceNumber} konnten wir leider keinen Zahlungseingang feststellen. Wir bitten Sie nun, den offenen Betrag umgehend zu begleichen.`;
  } else if (level === 3) {
    title = "2. Mahnung / Letzte Aufforderung";
    introText = `da Sie auf unsere bisherigen Schreiben zur Rechnung Nr. ${invoice.invoiceNumber} nicht reagiert haben, fordern wir Sie hiermit letztmalig auf, den offenen Betrag zu überweisen.`;
  }

  const issuedDate = (
    level === 1
      ? invoice.firstReminderSentAt
      : level === 2
        ? invoice.secondReminderSentAt
        : invoice.thirdReminderSentAt
  )
    ? new Date(
        (level === 1
          ? invoice.firstReminderSentAt
          : level === 2
            ? invoice.secondReminderSentAt
            : invoice.thirdReminderSentAt) as Date,
      )
    : new Date();

  const newDeadline = new Date(issuedDate);
  newDeadline.setDate(newDeadline.getDate() + deadlineDays);
  const deadlineDateStr = formatDate(newDeadline);
  const issuedDateStr = formatDate(issuedDate);

  const pdfDoc = await PDFDocument.create();
  const { font, boldFont } = await embedDocumentFonts(pdfDoc);

  const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - TOP_MARGIN;

  const fileName = company.logoUrl ? path.basename(company.logoUrl) : null;
  const logoPath = fileName
    ? path.join(process.cwd(), "public", "assets", fileName)
    : "";

  if (logoPath && fs.existsSync(logoPath)) {
    const logoImageBytes = fs.readFileSync(logoPath);
    const isPng = logoPath.toLowerCase().endsWith(".png");
    const logoImage = isPng
      ? await pdfDoc.embedPng(logoImageBytes)
      : await pdfDoc.embedJpg(logoImageBytes);

    const logoDims = logoImage.scale(0.25);
    page.drawImage(logoImage, {
      x: 50,
      y: y - logoDims.height + 20,
      width: logoDims.width,
      height: logoDims.height,
    });
  }

  page.drawText(`${title}`, { x: 400, y, size: 9, font: boldFont });
  y -= 15;
  page.drawText(`Datum: ${issuedDateStr}`, {
    x: 400,
    y,
    size: 9,
    font,
  });
  y -= 15;
  page.drawText(`Orig. Rechnungs-Nr.: ${invoice.invoiceNumber}`, {
    x: 400,
    y,
    size: 9,
    font,
  });

  if (invoice.customerNumber) {
    y -= 15;
    page.drawText(`Kunden-Nr.: ${invoice.customerNumber}`, {
      x: 400,
      y,
      size: 9,
      font,
    });
  }
  const companyName = getDisplayCompanyName(company);

  y -= 40;
  const companyAddress = `${companyName}, ${company.street} ${company.houseNumber}, ${company.zipCode} ${company.city}`;
  y -= 40;
  page.drawText(companyAddress, { x: 50, y, size: 7, font });
  y -= 15;

  page.drawText(invoice.customerName, { x: 50, y, size: 12, font });
  y -= 15;
  page.drawText(`${invoice.customerStreet} ${invoice.customerHouseNumber}`, {
    x: 50,
    y,
    size: 12,
    font,
  });
  y -= 15;
  page.drawText(`${invoice.customerZipCode} ${invoice.customerCity}`, {
    x: 50,
    y,
    size: 12,
    font,
  });

  y -= 60;

  page.drawText(title, { x: 50, y, size: 14, font: boldFont });
  y -= 25;

  const textHeight = drawWrappedText(
    page,
    `Sehr geehrte Damen und Herren,`,
    50,
    y,
    500,
    font,
    11,
  );
  y -= textHeight + 10;

  const introHeight = drawWrappedText(page, introText, 50, y, 500, font, 11);
  y -= introHeight + 20;

  const headers = ["Beschreibung", "Betrag"];
  const colWidths = [400, 100];
  const startX = 50;
  const tableWidth = 500;

  y = drawTableHeader(
    page,
    y,
    headers,
    colWidths,
    startX,
    tableWidth,
    font,
    boldFont,
  );

  const { grossTotal: grandTotal } = computeInvoiceTotals(invoice.items, {
    isSubjectToVAT: company.isSubjectToVAT,
    taxTreatment: invoice.taxTreatment,
  });

  page.drawText(`Offener Betrag aus Rechnung Nr. ${invoice.invoiceNumber}`, {
    x: 50,
    y,
    size: 11,
    font,
  });
  page.drawText(`${grandTotal.toFixed(2)} €`, { x: 450, y, size: 11, font });
  y -= 20;

  if (mahngebuehr > 0) {
    page.drawText(`Mahngebühr`, { x: 50, y, size: 11, font });
    page.drawText(`${mahngebuehr.toFixed(2)} €`, { x: 450, y, size: 11, font });
    y -= 20;
  }

  page.drawLine({
    start: { x: 350, y: y + 5 },
    end: { x: 550, y: y + 5 },
    thickness: 1,
    color: rgb(0, 0, 0),
  });

  const totalDunning = grandTotal + mahngebuehr;

  y -= 10;
  page.drawText(`Zu zahlender Gesamtbetrag:`, {
    x: 250,
    y,
    size: 12,
    font: boldFont,
  });
  page.drawText(`${totalDunning.toFixed(2)} €`, {
    x: 450,
    y,
    size: 12,
    font: boldFont,
    color: rgb(0.8, 0, 0),
  });

  y -= 40;

  const closingText = `Bitte überweisen Sie den Gesamtbetrag in Höhe von ${totalDunning.toFixed(2)} € bis zum ${deadlineDateStr} auf das unten genannte Konto.`;
  drawWrappedText(page, closingText, 50, y, 500, font, 11);

  drawFooter(page, company, FOOTER_Y, font, boldFont);

  markAsPdfA3(pdfDoc, {
    title: `Mahnung Nr. ${level} zur Rechnung ${invoice.invoiceNumber}`,
    createdAt: new Date(),
  });

  const pdfBytes = await pdfDoc.save();
  return new Uint8Array(pdfBytes);
}
