"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useAuth } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import { PageLoader, UploadLogoSection } from "./";

export default function CompanyLogoPage() {
  const t = useTranslations("company");
  const router = useRouter();
  const { isOrgAdmin, orgId, isLoading: isAuthLoading } = useAuth();
  const hasAdminAccess = !orgId || isOrgAdmin;

  useEffect(() => {
    if (isAuthLoading || hasAdminAccess) return;

    router.replace(APP_ROUTES.COMPANY);
  }, [hasAdminAccess, isAuthLoading, router]);

  if (isAuthLoading || !hasAdminAccess) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <PageLoader label={t("logoPage.loading")} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{t("logoPage.title")}</h2>
        <Link
          href={APP_ROUTES.COMPANY}
          className="text-sm underline hover:decoration-0"
        >
          {t("logoPage.back")}
        </Link>
      </div>
      <section className="rounded-xl bg-gray-100 p-4 shadow dark:bg-gray-950 dark:text-white">
        <UploadLogoSection onUploaded={() => router.push(APP_ROUTES.COMPANY)} />
      </section>
    </div>
  );
}
