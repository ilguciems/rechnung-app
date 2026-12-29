import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import {
  type EmailTemplateKind,
  emailTemplateInputSchema,
} from "@/lib/email-templates";
import { toCustomEmailTemplate } from "@/lib/email-templates/dto";
import { sanitizeEmailHtml } from "@/lib/email-templates/sanitize";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { isAllowedRequestOrigin } from "@/lib/verify-request-origin";

type RouteContext = { params: Promise<{ id: string }> };

/** The built-in template is hidden only while a custom one exists. */
async function resetHiddenSystemIfUnused(
  organizationId: string,
  kind: EmailTemplateKind,
) {
  const remaining = await prisma.emailTemplate.count({
    where: { organizationId, kind },
  });
  if (remaining > 0) return;
  await prisma.emailTemplateKindSetting.updateMany({
    where: { organizationId, kind, systemHidden: true },
    data: { systemHidden: false },
  });
}

export async function PATCH(req: Request, context: RouteContext) {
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

    const { id } = await context.params;
    const existing = await prisma.emailTemplate.findFirst({
      where: { id, organizationId: session.org.id },
      select: { id: true, kind: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: t("emailTemplateNotFound") },
        { status: 404 },
      );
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

    const kindChanged = existing.kind !== parsed.data.kind;
    const updated = await prisma.emailTemplate.update({
      where: { id },
      data: {
        name: parsed.data.name,
        kind: parsed.data.kind,
        subject: parsed.data.subject,
        bodyHtml,
        // The default belongs to one purpose: a moved template starts unset.
        ...(kindChanged ? { isDefault: false } : {}),
      },
    });

    if (kindChanged) {
      await resetHiddenSystemIfUnused(session.org.id, existing.kind);
    }

    return NextResponse.json({ template: toCustomEmailTemplate(updated) });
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

export async function DELETE(req: Request, context: RouteContext) {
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

    const { id } = await context.params;
    const existing = await prisma.emailTemplate.findFirst({
      where: { id, organizationId: session.org.id },
      select: { id: true, kind: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: t("emailTemplateNotFound") },
        { status: 404 },
      );
    }

    await prisma.emailTemplate.delete({ where: { id } });
    await resetHiddenSystemIfUnused(session.org.id, existing.kind);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: t("internalServerError") },
      { status: 500 },
    );
  }
}
