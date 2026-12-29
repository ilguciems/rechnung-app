import Ably from "ably";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { auth } from "@/lib/auth";
import { berlinDayEnd, berlinDayStart } from "@/lib/berlin-date";
import { resolveCustomer } from "@/lib/customer";
import { DEFAULT_ELECTRONIC_ADDRESS_SCHEME } from "@/lib/einvoice/electronic-address";
import { isMailConfigured } from "@/lib/email-capability";
import {
  INVOICE_DISPATCH_FILTERS,
  INVOICE_STATUS_FILTERS,
  INVOICE_TYPE_FILTERS,
  type InvoiceStatusFilter,
} from "@/lib/invoice-filters";
import {
  formatInvoiceNumber,
  invoiceNumberCounterSuffix,
} from "@/lib/invoice-number";
import {
  getOverduePaymentLevel,
  overdueInvoiceWhere,
} from "@/lib/invoice-overdue";
import { computeInvoiceTotals } from "@/lib/invoice-totals";
import { toInvoiceAmounts } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import { DEFAULT_TAX_TREATMENT } from "@/lib/tax-treatment";
import { DEFAULT_UNIT_CODE } from "@/lib/units";
import { validateQuery } from "@/lib/validateQuery";
import { normalizeVatId } from "@/lib/vat-id";
import { invoiceSchemaFor } from "@/lib/zod-schema";

const querySchema = z.object({
  search: z.string().optional(),
  status: z.enum(INVOICE_STATUS_FILTERS).optional(),
  type: z.enum(INVOICE_TYPE_FILTERS).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  dispatched: z.enum(INVOICE_DISPATCH_FILTERS).optional(),
  page: z.string().transform(Number).default(1),
  pageSize: z.string().transform(Number).default(10),
});

/**
 * A status filter is a question about one document lifecycle: an invoice is
 * open, paid or fully reversed, a storno either waits for its refund or was
 * refunded (docs/e-invoicing.md, Phase 11).
 */
const statusWhere: Record<
  Exclude<InvoiceStatusFilter, "overdue">,
  Prisma.InvoiceWhereInput
> = {
  open: { status: "OPEN" },
  paid: { status: "PAID" },
  cancelled: { status: "CANCELLED" },
  "refund-pending": {
    documentType: "STORNO",
    refundedAt: null,
    stornoOf: { is: { isPaid: true } },
  },
  refunded: { documentType: "STORNO", refundedAt: { not: null } },
};

const whereForStatus = (
  status: InvoiceStatusFilter,
  now: Date = new Date(),
): Prisma.InvoiceWhereInput =>
  status === "overdue" ? overdueInvoiceWhere(now) : statusWhere[status];

type QueryType = z.infer<typeof querySchema>;

export async function GET(req: Request) {
  const t = await getTranslations("apiErrors");
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  const userId = session.user.id;
  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    include: {
      organization: {
        include: {
          company: true,
        },
      },
    },
  });

  if (!membership?.organization.company) {
    return NextResponse.json(
      { error: t("noCompanyAssigned") },
      { status: 400 },
    );
  }

  const companyId = membership.organization.company.id;
  const lastInvoiceNumber = membership.organization.company.lastInvoiceNumber;
  const lastInvoiceSuffix =
    lastInvoiceNumber > 0
      ? invoiceNumberCounterSuffix(lastInvoiceNumber)
      : null;

  return validateQuery(
    req,
    querySchema,
    async ({
      search,
      status,
      type,
      from,
      to,
      dispatched,
      page,
      pageSize,
    }: QueryType) => {
      const where: Prisma.InvoiceWhereInput = {
        companyId,
        AND: [
          search
            ? {
                OR: [
                  { customerName: { contains: search, mode: "insensitive" } },
                  { invoiceNumber: { contains: search, mode: "insensitive" } },
                  { customerNumber: { contains: search, mode: "insensitive" } },
                ],
              }
            : {},
          type === "storno"
            ? { documentType: "STORNO" }
            : type === "invoice"
              ? { documentType: "INVOICE" }
              : {},
          status ? whereForStatus(status) : {},
          // The invoice date is a Berlin calendar day (the one the list prints).
          from ? { createdAt: { gte: berlinDayStart(from) } } : {},
          to ? { createdAt: { lte: berlinDayEnd(to) } } : {},
          dispatched
            ? { dispatchedAt: dispatched === "true" ? { not: null } : null }
            : {},
        ],
      };

      const [total, invoices] = await Promise.all([
        prisma.invoice.count({ where }),
        prisma.invoice.findMany({
          where,
          include: {
            items: true,
            // isPaid decides whether a storno offers the refund action: only
            // money that was received can go back.
            stornoOf: {
              select: { id: true, invoiceNumber: true, isPaid: true },
            },
            stornos: { select: { id: true, invoiceNumber: true } },
            archives: { select: { id: true }, take: 1 },
            companySnapshot: {
              select: { eInvoiceEnabled: true, isSubjectToVAT: true },
            },
          },
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      const invoicesWithOverduePaymentLevel = invoices.map((invoice) => {
        const { archives, ...row } = invoice;
        const editable =
          invoice.documentType === "INVOICE" &&
          invoice.status === "OPEN" &&
          invoice.dispatchedAt === null &&
          invoice.invoiceSentAt === null &&
          archives.length === 0 &&
          invoice.stornos.length === 0 &&
          (membership.role === "admin" || invoice.createdByUserId === userId);
        // Deleting a draft takes its number back, which only keeps the run
        // gapless while it is the highest-numbered invoice (the counter's
        // current value) and has left the house in no way at all.
        const deletable =
          lastInvoiceSuffix !== null &&
          row.documentType === "INVOICE" &&
          row.invoiceNumber.endsWith(lastInvoiceSuffix) &&
          row.invoiceSentAt === null &&
          row.stornos.length === 0 &&
          archives.length === 0 &&
          (membership.role === "admin" || row.createdByUserId === userId);

        const converted = toInvoiceAmounts({
          ...row,
          // The XML action is only offered for a document that was issued as an
          // e-invoice; a later switch-on does not turn old PDFs into e-invoices,
          // and a private customer (B2C) never gets one.
          eInvoiceEnabled:
            (invoice.companySnapshot?.eInvoiceEnabled ?? false) &&
            invoice.customerIsBusiness !== false,
          editable,
          deletable,
          overduePaymentLevel: getOverduePaymentLevel(invoice),
        });
        // The list mails templates that quote the total; the PDF and the
        // e-invoice already use these same totals.
        const grossTotal = computeInvoiceTotals(converted.items, {
          isSubjectToVAT: invoice.companySnapshot?.isSubjectToVAT ?? false,
          taxTreatment: invoice.taxTreatment,
        }).grossTotal;

        return { ...converted, total: grossTotal };
      });

      return NextResponse.json({
        data: invoicesWithOverduePaymentLevel,
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      });
    },
  );
}

export async function POST(req: Request) {
  const t2 = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t2("unauthorized") }, { status: 401 });
    }
    // 1. Validate input. The organisation decides whether the invoice goes out
    // by email, and that channel is frozen on creation - so it is fetched before
    // the body is validated, which is what makes the email address mandatory.
    const userId = session.user.id;
    const organization = await prisma.organization.findFirst({
      where: {
        members: {
          some: {
            userId,
          },
        },
      },
      select: {
        id: true,
        mailjet: {
          select: { isEnabled: true, publicKeyEnc: true, privateKeyEnc: true },
        },
        company: {
          select: {
            id: true,
            name: true,
            street: true,
            houseNumber: true,
            addressSupplement: true,
            zipCode: true,
            city: true,
            country: true,
            phone: true,
            email: true,
            contactPoint: true,
            iban: true,
            bic: true,
            bank: true,
            logoUrl: true,
            isSubjectToVAT: true,
            firstTaxRate: true,
            secondTaxRate: true,
            legalForm: true,
            steuernummer: true,
            ustId: true,
            handelsregisternummer: true,
            eInvoiceEnabled: true,
            eInvoiceFormat: true,
          },
        },
      },
    });

    if (!organization?.company) {
      return NextResponse.json(
        { error: t2("organizationNoCompany") },
        { status: 400 },
      );
    }

    const data = invoiceSchemaFor(
      isMailConfigured(organization.mailjet),
      t2("customerEmailRequired"),
    ).parse(await req.json());

    // 2. Check company exists

    const companyData = organization?.company;
    const companyId = companyData?.id;

    if (!companyData) {
      return NextResponse.json({ error: t2("noCompanyData") }, { status: 400 });
    }

    // §13b UStG needs a seller who charges VAT; the form hides the switch for
    // everyone else and a client must not be able to smuggle it in.
    const taxTreatment = data.taxTreatment ?? DEFAULT_TAX_TREATMENT;

    if (taxTreatment === "REVERSE_CHARGE" && !companyData.isSubjectToVAT) {
      return NextResponse.json(
        { error: t2("reverseChargeNotVatLiable") },
        { status: 400 },
      );
    }

    // 2. Find latest snapshot
    let snapshot = await prisma.companySnapshot.findFirst({
      where: { companyId: companyData.id },
      orderBy: { createdAt: "desc" },
    });

    // 3. Create snapshot if missing
    if (!snapshot) {
      snapshot = await prisma.companySnapshot.create({
        data: {
          ...companyData,
          // A snapshot identifies the seller; the id is the company's, not a
          // field of the snapshot row.
          companyId: companyData.id,
        },
      });
    }

    // Resolve the customer master data; the invoice keeps its own copy of the
    // address as an immutable snapshot.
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
      companyId,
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

    let attemptedCounter = 0;
    const createInvoice = () =>
      prisma.$transaction(async (tx) => {
        const updatedCompany = await tx.company.update({
          where: { id: companyId },
          data: {
            lastInvoiceNumber: { increment: 1 },
          },
          select: { lastInvoiceNumber: true },
        });

        const nextNumber = updatedCompany.lastInvoiceNumber;
        attemptedCounter = nextNumber;
        const currentYear = new Date().getFullYear();

        const invoiceNumber = formatInvoiceNumber(currentYear, nextNumber);

        const deliveryMethod = organization?.mailjet?.isEnabled
          ? "EMAIL"
          : "POST";

        const paidAtIssue = data.paidAtIssue ?? false;
        const paymentMethod = paidAtIssue
          ? data.paymentMethod?.trim() || null
          : null;

        return await tx.invoice.create({
          data: {
            invoiceNumber,
            companyId,
            companySnapshotId: snapshot.id,
            isPaid: paidAtIssue,
            status: paidAtIssue ? "PAID" : "OPEN",
            paidAt: paidAtIssue ? new Date() : null,
            paidAtIssue,
            paymentMethod,
            // BT-72. An empty field means "the day the invoice was written"; the
            // mapper and the page then state exactly that.
            serviceDate: data.serviceDate
              ? new Date(`${data.serviceDate}T00:00:00Z`)
              : null,
            createdByUserId: session.user.id,
            deliveryMethod: deliveryMethod,

            customerId: customer.id,
            customerNumber: customer.customerNumber,
            customerName: data.customerName.trim(),
            customerStreet: data.customerStreet.trim(),
            customerHouseNumber: data.customerHouseNumber.trim(),
            customerAddressSupplement:
              data.customerAddressSupplement?.trim() || null,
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

            items: {
              create: data.items.map((item) => ({
                description: item.description.trim(),
                quantity: item.quantity,
                // A position without a unit is a piece, which is what every invoice said
                // before the column existed.
                unitCode: item.unitCode ?? DEFAULT_UNIT_CODE,
                unitPrice: item.unitPrice,
                // A company that does not charge VAT never carries a rate on its
                // documents, even if the client sends one.
                taxRate: companyData.isSubjectToVAT ? item.taxRate : null,
              })),
            },
          },
          include: { items: true },
        });
      });

    let invoice: Awaited<ReturnType<typeof createInvoice>>;
    try {
      invoice = await createInvoice();
    } catch (error) {
      // The counter fell behind an existing number (a former bug, an import):
      // lift it past the collision and try once more instead of locking the
      // company out of creating invoices for good.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        await prisma.company.updateMany({
          where: { id: companyId, lastInvoiceNumber: { lt: attemptedCounter } },
          data: { lastInvoiceNumber: attemptedCounter },
        });
        invoice = await createInvoice();
      } else {
        throw error;
      }
    }

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${organization.id}`);

      channel
        .publish({
          name: "invoice_created",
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
      organizationId: organization.id,
      companyId,
      action: "CREATE",
      entityType: "INVOICE",
      entityId: invoice.id,
      metadata: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
      },
    });

    return NextResponse.json(toInvoiceAmounts(invoice));
  } catch (error) {
    // zod validation error
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((e) => e.message).join(", ") },
        { status: 400 },
      );
    }

    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t2("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t2("serverError") }, { status: 500 });
  }
}
