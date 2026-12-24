"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth, useCompany } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import {
  CompanySection,
  InviteWarningModal,
  MemberCompanyView,
  PageLoader,
  UploadLogoSection,
} from "./";

type OnboardingProps = {
  hasPendingInvite: boolean;
  userName: string;
};

export default function Onboarding({
  hasPendingInvite,
  userName,
}: OnboardingProps) {
  const t = useTranslations("mainPage");
  const router = useRouter();
  const { data: company, isLoading: isCompanyLoading } = useCompany();
  const { isOrgAdmin, orgId, isLoading: isAuthLoading } = useAuth();

  const isLoading = isCompanyLoading || isAuthLoading;
  const canCreateOrEditCompany = !orgId || isOrgAdmin;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <PageLoader label={t("loading")} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {hasPendingInvite && <InviteWarningModal />}
      {!company && (
        <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-5 text-gray-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-gray-300">
          <p className="font-medium text-gray-900 dark:text-gray-100">
            {t("welcome", { userName })}
          </p>
          <p>{t("description")}</p>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {t.rich("note", {
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
        </div>
      )}

      {canCreateOrEditCompany ? (
        <>
          <UploadLogoSection />
          <CompanySection
            onCreated={() => {
              router.push(APP_ROUTES.INVOICES_NEW);
              router.refresh();
            }}
          />
        </>
      ) : (
        <MemberCompanyView />
      )}

      {!company && (
        <section
          role="alert"
          aria-live="polite"
          className="rounded border border-gray-200 bg-gray-50 p-4 text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
        >
          {t("enterCompanyData")}
        </section>
      )}
    </div>
  );
}
