import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { resolveCustomer } from "@/lib/customer";
import diffObjects from "@/lib/diff-objects";
import { DEFAULT_ELECTRONIC_ADDRESS_SCHEME } from "@/lib/einvoice/electronic-address";
import { getAuthData } from "@/lib/get-auth-data";
import {
  toAmount,
  toCompanyAmounts,
  toInvoiceAmounts,
  toRate,
} from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import { DEFAULT_TAX_TREATMENT } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE } from "@/lib/units";
import { normalizeVatId } from "@/lib/vat-id";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";
import { invoiceSchemaFor } from "@/lib/zod-schema";

const paymentSchema = z.object({
  isPaid: z.boolean({ error: "Bezahlstatus ist erforderlich" }),
  paidAt: z.iso.datetime().nullish(),
  paymentMethod: z.string().trim().max(100).nullish(),
});

/** Bookkeeping only (Phase 11): a storno records the day its money went back. */
const refundSchema = z.object({
  refundedAt: z.iso.date("Ungültiges Rückzahlungsdatum").nullable(),
});

const patchSchema = z.union([paymentSchema, refundSchema]);

/**
 * Read-only view of a single invoice for the HTML preview. Deliberately has no
 * side effects, unlike the PDF route that marks invoices as sent and logs the
 * download.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");

  try {
    const { id } = await context.params;
    const session = await getAuthData();

    if (!session?.org?.companyId) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      include: {
        items: true,
        companySnapshot: true,
        stornoOf: { select: { invoiceNumber: true, createdAt: true } },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    return NextResponse.json({
      ...toInvoiceAmounts(invoice),
      companySnapshot: invoice.companySnapshot
        ? toCompanyAmounts(invoice.companySnapshot)
        : null,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());
    const session = await getAuthData();

    if (!session?.org?.companyId) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    if ("refundedAt" in body) {
      const storno = await prisma.invoice.findUnique({
        where: { id, companyId: session.org.companyId },
        select: {
          id: true,
          invoiceNumber: true,
          documentType: true,
          refundedAt: true,
          stornoOf: { select: { isPaid: true } },
        },
      });

      if (!storno) {
        return NextResponse.json(
          { error: t("noInvoiceFound") },
          { status: 404 },
        );
      }

      if (storno.documentType !== "STORNO") {
        return NextResponse.json(
          { error: t("refundOnlyForStorno") },
          { status: 409 },
        );
      }

      // Only money that was actually received can go back; a storno of an
      // unpaid invoice has nothing to refund.
      if (!storno.stornoOf?.isPaid) {
        return NextResponse.json(
          { error: t("refundOriginalNotPaid") },
          { status: 409 },
        );
      }

      const refundedAt = body.refundedAt
        ? new Date(`${body.refundedAt}T00:00:00.000Z`)
        : null;

      const invoice = await prisma.invoice.update({
        where: { id: storno.id },
        data: { refundedAt },
        include: { items: true },
      });

      try {
        const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
        const channel = ably.channels.get(`org-${session.org.id}`);

        channel
          .publish({
            name: "invoice_refunded",
            data: {
              id: invoice.id,
              number: invoice.invoiceNumber,
              userName: session.user.name,
              refundedAt: invoice.refundedAt?.toISOString() ?? null,
            },
            clientId: session.user.id,
          })
          .catch((err) => console.error("Ably publish error:", err));
      } catch (e) {
        console.error("Ably setup error:", e);
      }

      await logActivity({
        userId: session.user.id,
        organizationId: session.org.id,
        companyId: invoice.companyId,
        action: "UPDATE",
        entityType: "INVOICE",
        entityId: invoice.id,
        metadata: {
          type: "storno",
          invoiceNumber: invoice.invoiceNumber,
          changes: {
            refundedAt: {
              old: storno.refundedAt?.toISOString() ?? null,
              new: invoice.refundedAt?.toISOString() ?? null,
            },
          },
        },
      });

      return NextResponse.json(toInvoiceAmounts(invoice));
    }

    const { isPaid, paidAt, paymentMethod } = body;

    const existing = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      select: {
        id: true,
        status: true,
        paidAtIssue: true,
        paidAt: true,
        paymentMethod: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    if (existing.status === "CANCELLED" || existing.status === "ISSUED") {
      return NextResponse.json(
        { error: t("invoiceNotPayable") },
        { status: 409 },
      );
    }

    // A document issued with the "received with thanks" note cannot be turned
    // back into an open invoice: the customer's copy would contradict the record.
    if (!isPaid && existing.paidAtIssue) {
      return NextResponse.json(
        { error: t("invoicePaidAtIssue") },
        { status: 409 },
      );
    }

    const invoice = await prisma.invoice.update({
      where: { id: existing.id },
      data: {
        isPaid,
        status: isPaid ? "PAID" : "OPEN",
        paidAt: isPaid ? (paidAt ? new Date(paidAt) : new Date()) : null,
        paymentMethod: isPaid ? paymentMethod || null : null,
      },
      include: { items: true },
    });

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_paid",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
            isPaid: invoice.isPaid,
            status: invoice.status,
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    const changes = {
      status: {
        old: existing.status,
        new: invoice.status,
      },
      paidAt: {
        old: existing.paidAt?.toISOString() ?? null,
        new: invoice.paidAt?.toISOString() ?? null,
      },
      paymentMethod: {
        old: existing.paymentMethod,
        new: invoice.paymentMethod,
      },
    };

    await logActivity({
      userId: session.user.id,
      organizationId: session.org?.id,
      companyId: invoice.companyId,
      action: "UPDATE",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        changes,
      },
    });

    return NextResponse.json(toInvoiceAmounts(invoice));
  } catch (error) {
    console.error(error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((issue) => issue.message).join(", ") },
        { status: 400 },
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}

type DraftEditConflictKey =
  | "invoiceEditArchived"
  | "invoiceEditHasStorno"
  | "invoiceEditConflict";

/** A draft that stopped being editable between the check and the write. */
class DraftEditConflict extends Error {
  constructor(readonly key: DraftEditConflictKey) {
    super(key);
  }
}

const itemForDiff = (item: {
  description: string;
  quantity: number;
  unitCode: string | null;
  unitPrice: Prisma.Decimal | number;
  taxRate: Prisma.Decimal | number | null;
}) => ({
  description: item.description,
  quantity: item.quantity,
  unitCode: item.unitCode,
  unitPrice: toAmount(item.unitPrice),
  taxRate: toRate(item.taxRate),
});

/** Fields a draft edit may change; the change is diffed for the audit trail. */
const EDITABLE_FIELDS = [
  "customerName",
  "customerStreet",
  "customerHouseNumber",
  "customerAddressSupplement",
  "customerZipCode",
  "customerCity",
  "customerCountry",
  "customerEmail",
  "buyerReference",
  "customerPhone",
  "customerIsBusiness",
  "customerElectronicAddress",
  "customerElectronicAddressScheme",
  "sellerIdentifier",
  "customerVatId",
  "taxTreatment",
  "serviceDate",
] as const;

/**
 * Edits an invoice that has not been sent yet (docs/rechnungskorrektur.md §5).
 *
 * Once the document has left the house — emailed, printed or archived — it is
 * immutable and a Rechnungskorrektur takes over; here only the customer block,
 * buyer reference, delivery date and items of an untouched draft change. The
 * number, issue date, delivery channel and seller snapshot stay as they were.
 */
export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  try {
    if (!isAllowedRequestOrigin(req)) {
      return NextResponse.json({ error: t("forbidden") }, { status: 403 });
    }

    const session = await getAuthData();

    if (!session?.org?.companyId) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const { id } = await context.params;

    const existing = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      include: {
        items: true,
        companySnapshot: { select: { isSubjectToVAT: true } },
        stornos: { select: { id: true } },
        archives: { select: { id: true }, take: 1 },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    if (existing.documentType !== "INVOICE") {
      return NextResponse.json(
        { error: t("invoiceNotEditable") },
        { status: 409 },
      );
    }

    if (
      session.org.role !== "admin" &&
      existing.createdByUserId !== session.user.id
    ) {
      return NextResponse.json(
        { error: t("invoiceEditOtherUser") },
        { status: 403 },
      );
    }

    if (existing.dispatchedAt || existing.invoiceSentAt) {
      return NextResponse.json(
        { error: t("invoiceAlreadyDispatched") },
        { status: 409 },
      );
    }

    if (existing.archives.length > 0) {
      return NextResponse.json(
        { error: t("invoiceEditArchived") },
        { status: 409 },
      );
    }

    if (existing.stornos.length > 0) {
      return NextResponse.json(
        { error: t("invoiceEditHasStorno") },
        { status: 409 },
      );
    }

    if (existing.status !== "OPEN") {
      return NextResponse.json(
        { error: t("invoiceEditNotOpen") },
        { status: 409 },
      );
    }

    const data = invoiceSchemaFor(
      existing.deliveryMethod === "EMAIL",
      t("customerEmailRequired"),
    ).parse(await req.json());

    // §13b UStG needs a seller who charges VAT; the snapshot is what the
    // document will print, so it decides here as well.
    const taxTreatment = data.taxTreatment ?? DEFAULT_TAX_TREATMENT;

    if (
      taxTreatment === "REVERSE_CHARGE" &&
      !existing.companySnapshot?.isSubjectToVAT
    ) {
      return NextResponse.json(
        { error: t("reverseChargeNotVatLiable") },
        { status: 400 },
      );
    }

    const customerIsBusiness = data.customerIsBusiness ?? true;
    const customerElectronicAddress =
      data.customerElectronicAddress?.trim() || null;
    const customerElectronicAddressScheme = customerElectronicAddress
      ? (data.customerElectronicAddressScheme ??
        DEFAULT_ELECTRONIC_ADDRESS_SCHEME)
      : null;
    const sellerIdentifier = data.sellerIdentifier?.trim() || null;
    // A private customer has no VAT identifier: the hidden field must neither
    // store one nor wipe what the master holds.
    const customerVatId = customerIsBusiness
      ? normalizeVatId(data.customerVatId) || null
      : null;

    const customer = await resolveCustomer(
      existing.companyId,
      {
        name: data.customerName,
        street: data.customerStreet,
        houseNumber: data.customerHouseNumber,
        addressSupplement: data.customerAddressSupplement,
        zipCode: data.customerZipCode,
        city: data.customerCity,
        country: data.customerCountry,
        email: data.customerEmail,
        phone: data.customerPhone,
      },
      {
        isBusiness: customerIsBusiness,
        electronicAddress: data.customerElectronicAddress,
        electronicAddressScheme: data.customerElectronicAddressScheme,
        sellerIdentifier: data.sellerIdentifier,
        vatId: customerIsBusiness ? data.customerVatId : undefined,
      },
    );

    const values = {
      customerId: customer.id,
      customerNumber: customer.customerNumber,
      customerName: data.customerName.trim(),
      customerStreet: data.customerStreet.trim(),
      customerHouseNumber: data.customerHouseNumber.trim(),
      customerAddressSupplement: data.customerAddressSupplement?.trim() || null,
      customerZipCode: data.customerZipCode.trim(),
      customerCity: data.customerCity.trim(),
      customerCountry: data.customerCountry.trim(),
      customerEmail: data.customerEmail?.trim() || null,
      buyerReference: data.buyerReference?.trim() || null,
      customerPhone: data.customerPhone?.trim() || null,
      customerIsBusiness,
      customerElectronicAddress,
      customerElectronicAddressScheme,
      sellerIdentifier,
      customerVatId,
      taxTreatment,
      serviceDate: data.serviceDate
        ? new Date(`${data.serviceDate}T00:00:00Z`)
        : null,
    };

    const items = data.items.map((item) => ({
      description: item.description.trim(),
      quantity: item.quantity,
      unitCode: item.unitCode ?? DEFAULT_UNIT_CODE,
      unitPrice: item.unitPrice,
      // A company that does not charge VAT never carries a rate into the
      // document, whatever the client sends.
      taxRate: existing.companySnapshot?.isSubjectToVAT ? item.taxRate : null,
    }));

    const invoice = await prisma.$transaction(async (tx) => {
      // A dispatch can win the race after the checks above: an archive or a
      // marker written since then closes the edit instead of the draft.
      const archived = await tx.documentArchive.findFirst({
        where: { invoiceId: id },
        select: { id: true },
      });

      if (archived) throw new DraftEditConflict("invoiceEditArchived");

      const storno = await tx.invoice.findFirst({
        where: { stornoOfId: id },
        select: { id: true },
      });

      if (storno) throw new DraftEditConflict("invoiceEditHasStorno");

      const updated = await tx.invoice.updateMany({
        where: {
          id,
          companyId: existing.companyId,
          documentType: "INVOICE",
          status: "OPEN",
          dispatchedAt: null,
          invoiceSentAt: null,
        },
        data: values,
      });

      if (updated.count === 0) {
        throw new DraftEditConflict("invoiceEditConflict");
      }

      // Nothing references a draft's items (`sourceItemId` exists only on
      // storno lines), so replacing them is safe.
      await tx.item.deleteMany({ where: { invoiceId: id } });
      await tx.item.createMany({
        data: items.map((item) => ({ ...item, invoiceId: id })),
      });

      return tx.invoice.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });
    });

    const oldValues = Object.fromEntries(
      EDITABLE_FIELDS.map((key) => [
        key,
        key === "serviceDate"
          ? (existing.serviceDate?.toISOString() ?? null)
          : existing[key],
      ]),
    );
    const newValues = Object.fromEntries(
      EDITABLE_FIELDS.map((key) => [
        key,
        key === "serviceDate" ? data.serviceDate || null : values[key],
      ]),
    );
    const changes = diffObjects(
      {
        ...oldValues,
        items: existing.items.map(itemForDiff),
      } as Record<string, Prisma.InputJsonValue>,
      {
        ...newValues,
        items,
      } as Record<string, Prisma.InputJsonValue>,
    );

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "invoice_updated",
          data: {
            id: invoice.id,
            number: invoice.invoiceNumber,
            userName: session.user.name,
          },
          clientId: session.user.id,
        })
        .catch((err) => console.error("Ably publish error:", err));
    } catch (e) {
      console.error("Ably setup error:", e);
    }

    await logActivity({
      userId: session.user.id,
      organizationId: session.org.id,
      companyId: invoice.companyId,
      action: "UPDATE",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        changes,
      },
    });

    return NextResponse.json(toInvoiceAmounts(invoice));
  } catch (error) {
    if (error instanceof DraftEditConflict) {
      return NextResponse.json({ error: t(error.key) }, { status: 409 });
    }

    console.error(error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((issue) => issue.message).join(", ") },
        { status: 400 },
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}
