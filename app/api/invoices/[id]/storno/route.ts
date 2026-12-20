import Ably from "ably";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { getAuthData } from "@/lib/get-auth-data";
import { toInvoiceAmounts } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import {
  checkStornoQuantities,
  formatStornoNumber,
  remainingQuantity,
} from "@/lib/storno";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

const stornoRequestSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1),
  reason: z.string().trim().max(500).optional().nullish(),
});

/** Remaining quantity of every original line that is not fully reversed yet. */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  const { id } = await context.params;
  const session = await getAuthData();

  if (!session?.org?.companyId) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const original = await prisma.invoice.findUnique({
    where: { id, companyId: session.org.companyId },
    include: {
      items: true,
      stornos: {
        include: {
          items: { select: { sourceItemId: true, quantity: true } },
        },
      },
    },
  });

  if (!original) {
    return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
  }

  if (original.documentType !== "INVOICE") {
    return NextResponse.json(
      { error: t("stornoInvalidDocument") },
      { status: 409 },
    );
  }

  if (original.status === "CANCELLED") {
    return NextResponse.json(
      { error: t("stornoAlreadyCancelled") },
      { status: 409 },
    );
  }

  const stornoedByItem = collectStornoedQuantities(original.stornos);
  const items = original.items
    .map((item) => ({
      itemId: item.id,
      description: item.description,
      unitPrice: Number(item.unitPrice),
      taxRate: item.taxRate === null ? null : Number(item.taxRate),
      quantity: remainingQuantity(
        item.quantity,
        stornoedByItem.get(item.id) ?? [],
      ),
    }))
    .filter((item) => item.quantity > 0);

  if (items.length === 0) {
    return NextResponse.json(
      { error: t("stornoNothingRemaining") },
      { status: 409 },
    );
  }

  return NextResponse.json({
    invoiceNumber: original.invoiceNumber,
    items,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiErrors");
  const { id } = await context.params;

  if (!isAllowedRequestOrigin(req)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  const session = await getAuthData();

  if (!session?.org?.companyId) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  try {
    const data = stornoRequestSchema.parse(await req.json());

    const original = await prisma.invoice.findUnique({
      where: { id, companyId: session.org.companyId },
      include: {
        items: true,
        stornos: {
          include: {
            items: { select: { sourceItemId: true, quantity: true } },
          },
        },
      },
    });

    if (!original) {
      return NextResponse.json({ error: t("noInvoiceFound") }, { status: 404 });
    }

    if (original.documentType !== "INVOICE") {
      return NextResponse.json(
        { error: t("stornoInvalidDocument") },
        { status: 409 },
      );
    }

    if (original.status === "CANCELLED") {
      return NextResponse.json(
        { error: t("stornoAlreadyCancelled") },
        { status: 409 },
      );
    }

    if (!original.companySnapshotId) {
      return NextResponse.json(
        { error: t("invoiceDataMissing") },
        { status: 400 },
      );
    }

    const stornoedByItem = collectStornoedQuantities(original.stornos);
    const check = checkStornoQuantities({
      requested: data.items,
      originalItems: original.items,
      stornoedByItem,
    });

    if (!check.ok) {
      const status = check.reason === "EXCEEDS_REMAINING" ? 409 : 400;
      const error =
        check.reason === "EXCEEDS_REMAINING"
          ? t("stornoExceedsRemaining")
          : check.reason === "UNKNOWN_ITEM"
            ? t("stornoInvalidItem")
            : t("stornoInvalidQuantity");

      return NextResponse.json({ error }, { status });
    }

    const itemsById = new Map(original.items.map((item) => [item.id, item]));

    const { storno, fullyReversed } = await prisma.$transaction(
      async (tx) => {
        const company = await tx.company.update({
          where: { id: original.companyId },
          data: { lastStornoNumber: { increment: 1 } },
          select: { lastStornoNumber: true },
        });

        const invoiceNumber = formatStornoNumber(
          new Date().getFullYear(),
          company.lastStornoNumber,
        );

        const created = await tx.invoice.create({
          data: {
            invoiceNumber,
            companyId: original.companyId,
            companySnapshotId: original.companySnapshotId,
            documentType: "STORNO",
            stornoOfId: original.id,
            status: "ISSUED",
            isPaid: false,
            createdByUserId: session.user.id,
            deliveryMethod: original.deliveryMethod,
            customerId: original.customerId,
            customerNumber: original.customerNumber,
            customerName: original.customerName,
            customerStreet: original.customerStreet,
            customerHouseNumber: original.customerHouseNumber,
            customerAddressSupplement: original.customerAddressSupplement,
            customerZipCode: original.customerZipCode,
            customerCity: original.customerCity,
            customerCountry: original.customerCountry,
            customerEmail: original.customerEmail,
            buyerReference: original.buyerReference,
            customerPhone: original.customerPhone,
            // A correction keeps the buyer's status: a B2C storno stays a plain
            // PDF, a B2B storno stays an e-invoice.
            customerIsBusiness: original.customerIsBusiness,
            customerElectronicAddress: original.customerElectronicAddress,
            customerElectronicAddressScheme:
              original.customerElectronicAddressScheme,
            sellerIdentifier: original.sellerIdentifier,
            // A credit note states the same treatment as what it reverses: an
            // ordinary storno keeps the VAT, a §13b one keeps the recipient
            // liable and needs the same VAT identifier.
            customerVatId: original.customerVatId,
            taxTreatment: original.taxTreatment,
            // A credit note states the same performance date as what it reverses.
            serviceDate: original.serviceDate,
            items: {
              create: data.items.map((line) => {
                const item = itemsById.get(line.itemId);

                return {
                  description: item?.description ?? "",
                  quantity: -line.quantity,
                  // A reversal keeps the unit of the line it reverses.
                  unitCode: item?.unitCode ?? null,
                  unitPrice: item?.unitPrice ?? 0,
                  taxRate: item?.taxRate ?? null,
                  sourceItemId: line.itemId,
                };
              }),
            },
          },
          include: {
            items: true,
            stornoOf: {
              select: { invoiceNumber: true, createdAt: true },
            },
          },
        });

        const fullyReversed = original.items.every((item) => {
          const requested =
            data.items.find((line) => line.itemId === item.id)?.quantity ?? 0;
          const already = stornoedByItem.get(item.id) ?? [];
          const left = remainingQuantity(item.quantity, [
            ...already,
            ...(requested > 0 ? [-requested] : []),
          ]);

          return left === 0;
        });

        if (fullyReversed) {
          await tx.invoice.update({
            where: { id: original.id },
            data: { status: "CANCELLED", cancelledAt: new Date() },
          });
        }

        return { storno: created, fullyReversed };
      },
      { isolationLevel: "Serializable" },
    );

    try {
      const ably = new Ably.Rest(process.env.ABLY_API_KEY as string);
      const channel = ably.channels.get(`org-${session.org.id}`);

      channel
        .publish({
          name: "storno_created",
          data: {
            id: storno.id,
            number: storno.invoiceNumber,
            sourceNumber: original.invoiceNumber,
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
      companyId: original.companyId,
      action: "CREATE",
      entityType: "INVOICE",
      entityId: storno.id,
      metadata: {
        type: "storno",
        stornoNumber: storno.invoiceNumber,
        sourceInvoiceNumber: original.invoiceNumber,
        ...(data.reason ? { reason: data.reason } : {}),
      },
    });

    if (fullyReversed) {
      await logActivity({
        userId: session.user.id,
        organizationId: session.org.id,
        companyId: original.companyId,
        action: "UPDATE",
        entityType: "INVOICE",
        entityId: original.id,
        metadata: {
          type: "invoice",
          invoiceNumber: original.invoiceNumber,
          changes: {
            status: { old: original.status, new: "CANCELLED" },
          },
        },
      });
    }

    return NextResponse.json(toInvoiceAmounts(storno), { status: 201 });
  } catch (error) {
    console.error(error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((issue) => issue.message).join(", ") },
        { status: 400 },
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2034") {
        return NextResponse.json(
          { error: t("stornoConflict") },
          { status: 409 },
        );
      }

      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}

function collectStornoedQuantities(
  stornos: readonly {
    items: readonly { sourceItemId: string | null; quantity: number }[];
  }[],
): Map<string, number[]> {
  const byItem = new Map<string, number[]>();

  for (const storno of stornos) {
    for (const line of storno.items) {
      if (!line.sourceItemId) continue;

      const list = byItem.get(line.sourceItemId) ?? [];
      list.push(line.quantity);
      byItem.set(line.sourceItemId, list);
    }
  }

  return byItem;
}
