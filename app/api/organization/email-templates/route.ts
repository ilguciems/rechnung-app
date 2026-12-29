import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import { emailTemplateInputSchema } from "@/lib/email-templates";
import {
  toCustomEmailTemplate,
  toEmailTemplateList,
} from "@/lib/email-templates/dto";
import { sanitizeEmailHtml } from "@/lib/email-templates/sanitize";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

export async function GET() {
  const t = await getTranslations("apiErrors");
  try {
    const session = await getAuthData();
    if (!session?.org) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }

    const [custom, settings] = await Promise.all([
      prisma.emailTemplate.findMany({
        where: { organizationId: session.org.id },
        orderBy: { createdAt: "asc" },
      }),
      prisma.emailTemplateKindSetting.findMany({
        where: { organizationId: session.org.id },
        select: { kind: true, systemHidden: true },
      }),
    ]);

    return NextResponse.json({
      templates: toEmailTemplateList(custom, settings),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: t("internalServerError") },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const t = await getTranslations("apiErrors");
  if (!isAllowedRequestOrigin(req)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  try {
    const session = await getAuthData();
    if (!session?.org) {
      return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
    }
    if (session.org.role !== "admin") {
      return NextResponse.json({ error: t("notAdmin") }, { status: 403 });
    }

    const parsed = emailTemplateInputSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? t("invalidEmailTemplate"),
        },
        { status: 400 },
      );
    }

    const bodyHtml = sanitizeEmailHtml(parsed.data.bodyHtml);
    if (!bodyHtml) {
      return NextResponse.json(
        { error: t("invalidEmailTemplate") },
        { status: 400 },
      );
    }

    const created = await prisma.emailTemplate.create({
      data: {
        organizationId: session.org.id,
        name: parsed.data.name,
        kind: parsed.data.kind,
        subject: parsed.data.subject,
        bodyHtml,
      },
    });

    return NextResponse.json(
      { template: toCustomEmailTemplate(created) },
      { status: 201 },
    );
  } catch (error) {
    console.error(error);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: t("emailTemplateNameExists") },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: t("internalServerError") },
      { status: 500 },
    );
  }
}
