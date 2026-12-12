import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import { auth } from "@/lib/auth";
import { isMailConfigured } from "@/lib/email-capability";
import { prisma } from "@/lib/prisma-client";

export async function GET() {
  const t = await getTranslations("apiErrors");
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const organization = await prisma.organization.findFirst({
      where: {
        members: {
          some: {
            userId: session.user.id,
          },
        },
      },
      select: {
        company: { select: { id: true } },
        mailjet: {
          select: {
            isEnabled: true,
            publicKeyEnc: true,
            privateKeyEnc: true,
          },
        },
      },
    });

    if (!organization) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const isEnabled = organization.mailjet?.isEnabled ?? false;
    const hasKeys = Boolean(
      organization.mailjet?.publicKeyEnc && organization.mailjet?.privateKeyEnc,
    );

    const undispatchedEmailInvoices = organization.company
      ? await prisma.invoice.count({
          where: {
            companyId: organization.company.id,
            deliveryMethod: "EMAIL",
            dispatchedAt: null,
            documentType: "INVOICE",
            status: { in: ["OPEN", "PAID"] },
            customerEmail: { not: null },
          },
        })
      : 0;

    return NextResponse.json({
      canSendEmail: isMailConfigured(organization.mailjet),
      isEnabled,
      hasKeys,
      undispatchedEmailInvoices,
    });
  } catch (error) {
    console.error(error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ error: t("databaseError") }, { status: 400 });
    }

    return NextResponse.json(
      {
        error: t("internalServerError"),
      },
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
        },
      },
    );
  }
}
