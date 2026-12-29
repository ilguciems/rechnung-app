import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  emailTemplatePreferencesSchema,
  SYSTEM_TEMPLATE_IDS,
} from "@/lib/email-templates";
import { toEmailTemplateList } from "@/lib/email-templates/dto";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

export async function PATCH(req: Request) {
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

    const parsed = emailTemplatePreferencesSchema.safeParse(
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

    const { kind, defaultTemplateId, systemHidden } = parsed.data;
    const organizationId = session.org.id;

    if (defaultTemplateId !== undefined) {
      if (defaultTemplateId === SYSTEM_TEMPLATE_IDS[kind]) {
        // The built-in template takes the default back and is visible again.
        await prisma.$transaction([
          prisma.emailTemplate.updateMany({
            where: { organizationId, kind },
            data: { isDefault: false },
          }),
          prisma.emailTemplateKindSetting.updateMany({
            where: { organizationId, kind, systemHidden: true },
            data: { systemHidden: false },
          }),
        ]);
      } else {
        if (defaultTemplateId.startsWith("system:")) {
          // A built-in id of another purpose; the prefix is reserved.
          return NextResponse.json(
            { error: t("invalidEmailTemplate") },
            { status: 400 },
          );
        }
        const target = await prisma.emailTemplate.findFirst({
          where: { id: defaultTemplateId, organizationId },
          select: { id: true, kind: true },
        });
        if (!target) {
          return NextResponse.json(
            { error: t("emailTemplateNotFound") },
            { status: 404 },
          );
        }
        if (target.kind !== kind) {
          return NextResponse.json(
            { error: t("invalidEmailTemplate") },
            { status: 400 },
          );
        }
        await prisma.$transaction([
          prisma.emailTemplate.updateMany({
            where: { organizationId, kind },
            data: { isDefault: false },
          }),
          prisma.emailTemplate.update({
            where: { id: target.id },
            data: { isDefault: true },
          }),
        ]);
      }
    }

    if (systemHidden !== undefined) {
      if (systemHidden) {
        const customCount = await prisma.emailTemplate.count({
          where: { organizationId, kind },
        });
        if (customCount === 0) {
          return NextResponse.json(
            { error: t("invalidEmailTemplate") },
            { status: 400 },
          );
        }
      }
      await prisma.emailTemplateKindSetting.upsert({
        where: { organizationId_kind: { organizationId, kind } },
        create: { organizationId, kind, systemHidden },
        update: { systemHidden },
      });
    }

    const [rows, settings] = await Promise.all([
      prisma.emailTemplate.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.emailTemplateKindSetting.findMany({
        where: { organizationId },
        select: { kind: true, systemHidden: true },
      }),
    ]);

    return NextResponse.json({
      templates: toEmailTemplateList(rows, settings),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: t("internalServerError") },
      { status: 500 },
    );
  }
}
