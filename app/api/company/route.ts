import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { logActivity } from "@/lib/activity-log";
import { auth } from "@/lib/auth";
import diffObjects from "@/lib/diff-objects";
import { eInvoiceReadiness } from "@/lib/einvoice/readiness";
import { getUserLogoUrl } from "@/lib/logo-url";
import { toCompanyAmounts } from "@/lib/money";
import { prisma } from "@/lib/prisma-client";
import { companyCreateSchema, companyPayloadSchema } from "@/lib/zod-schema";

// Get a company
export async function GET() {
  const t = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const membership = await prisma.organizationMember.findFirst({
      where: { userId: session.user.id },
      include: { organization: { include: { company: true } } },
    });

    if (!membership?.organization.company) {
      return NextResponse.json(null);
    }

    return NextResponse.json(toCompanyAmounts(membership.organization.company));
  } catch (error) {
    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json({ error: t("serverError") }, { status: 500 });
  }
}

// Create a new company
export async function POST(req: Request) {
  const t = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const userId = session.user.id;
    const data = companyCreateSchema.parse(await req.json());

    // check if organization already exists
    const existingOrg = await prisma.organization.findFirst({
      where: { ownerId: userId },
    });

    if (existingOrg) {
      return NextResponse.json(
        { error: t("organizationExists") },
        { status: 400 },
      );
    }

    // A logo uploaded on onboarding already lives under a timestamped
    // /api/assets URL; keep pointing at it instead of inventing a legacy path
    // that was never written.
    const logoUrl = await getUserLogoUrl(userId);

    // Transaction
    const result = await prisma.$transaction(async (tx) => {
      // Organization
      const organization = await tx.organization.create({
        data: {
          name: data.name,
          ownerId: userId,
          createdAt: new Date(),
        },
      });

      // Membership
      await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId,
          role: "admin",
        },
      });

      // Company
      const company = await tx.company.create({
        data: {
          ...data,
          logoUrl,
        },
      });

      // Link org → company
      await tx.organization.update({
        where: { id: organization.id },
        data: { companyId: company.id },
      });

      // Snapshot
      await tx.companySnapshot.create({
        data: {
          companyId: company.id,
          name: company.name,
          street: company.street,
          houseNumber: company.houseNumber,
          addressSupplement: company.addressSupplement,
          zipCode: company.zipCode,
          city: company.city,
          country: company.country,
          phone: company.phone,
          email: company.email,
          contactPoint: company.contactPoint,
          iban: company.iban,
          bic: company.bic,
          bank: company.bank,
          logoUrl: company.logoUrl,
          isSubjectToVAT: company.isSubjectToVAT,
          firstTaxRate: company.firstTaxRate,
          secondTaxRate: company.secondTaxRate,
          legalForm: company.legalForm,
          steuernummer: company.steuernummer,
          ustId: company.ustId,
          handelsregisternummer: company.handelsregisternummer,
          eInvoiceEnabled: company.eInvoiceEnabled,
          eInvoiceFormat: company.eInvoiceFormat,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: session.user.id,
          organizationId: organization.id,
          companyId: company.id,
          action: "CREATE",
          entityType: "COMPANY",
          entityId: company.id,
          metadata: {
            type: "company",
          },
        },
      });

      return company;
    });

    return NextResponse.json(toCompanyAmounts(result));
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

// Update a company
export async function PATCH(req: Request) {
  const t = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const data = companyPayloadSchema.parse(await req.json());

    const membership = await prisma.organizationMember.findFirst({
      where: {
        userId: session.user.id,
        role: "admin",
      },
      include: {
        organization: true,
      },
    });

    if (!membership?.organization?.companyId) {
      return NextResponse.json(
        { error: t("companyNotFound") },
        { status: 404 },
      );
    }

    const oldCompanyData = await prisma.company.findUniqueOrThrow({
      where: { id: membership.organization.companyId },
    });

    // Turning the switch on — or keeping it on while a field it depends on
    // disappears — is only allowed when the document the switch promises can
    // actually be produced: the same fields `toXRechnung` refuses without. The
    // merged result is checked, not the patch, because a request may fill in the
    // missing field and enable the switch in one go.
    const eInvoiceEnabled =
      data.eInvoiceEnabled ?? oldCompanyData.eInvoiceEnabled;

    if (eInvoiceEnabled) {
      // `??` would treat an explicit null in the patch as "keep what is stored",
      // and clearing the contact person is exactly the case this check is for.
      const merged = (
        patched: string | null | undefined,
        stored: string | null,
      ) => (patched === undefined ? stored : patched);

      const { ready, missing } = eInvoiceReadiness({
        ustId: merged(data.ustId, oldCompanyData.ustId),
        steuernummer: merged(data.steuernummer, oldCompanyData.steuernummer),
        contactPoint: merged(data.contactPoint, oldCompanyData.contactPoint),
        phone: merged(data.phone, oldCompanyData.phone),
        email: merged(data.email, oldCompanyData.email),
      });

      if (!ready) {
        return NextResponse.json(
          {
            error: t(
              data.eInvoiceEnabled === true
                ? "einvoiceCannotEnable"
                : "einvoiceRequiresFields",
            ),
            missing,
          },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.company.update({
      where: { id: membership.organization.companyId },
      data,
    });

    await prisma.companySnapshot.create({
      data: {
        companyId: updated.id,
        name: updated.name,
        street: updated.street,
        houseNumber: updated.houseNumber,
        addressSupplement: updated.addressSupplement,
        zipCode: updated.zipCode,
        city: updated.city,
        country: updated.country,
        phone: updated.phone,
        email: updated.email,
        contactPoint: updated.contactPoint,
        iban: updated.iban,
        bic: updated.bic,
        bank: updated.bank,
        logoUrl: updated.logoUrl,
        isSubjectToVAT: updated.isSubjectToVAT,
        firstTaxRate: updated.firstTaxRate,
        secondTaxRate: updated.secondTaxRate,
        legalForm: updated.legalForm,
        steuernummer: updated.steuernummer,
        ustId: updated.ustId,
        handelsregisternummer: updated.handelsregisternummer,
        eInvoiceEnabled: updated.eInvoiceEnabled,
        eInvoiceFormat: updated.eInvoiceFormat,
      },
    });

    const changes = diffObjects(
      oldCompanyData as Record<string, Prisma.InputJsonValue>,
      data as Record<string, Prisma.InputJsonValue>,
    );

    await logActivity({
      userId: session.user.id,
      organizationId: membership.organization.id,
      companyId: updated.id,
      action: "UPDATE",
      entityType: "COMPANY",
      entityId: updated.id,
      metadata: {
        type: "company",
        changes,
      },
    });

    return NextResponse.json(toCompanyAmounts(updated));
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
