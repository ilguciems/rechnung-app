"use client";

import { useAuth, useCompany } from "@/hooks";
import {
  CompanySection,
  MemberCompanyView,
  StartLoadingScreen,
  UploadLogoSection,
} from "./";

export default function CompanyPage() {
  const { data: company, isLoading: isCompanyLoading } = useCompany();
  const { isOrgAdmin, orgId, isLoading: isAuthLoading } = useAuth();

  if (isAuthLoading || isCompanyLoading || !company) {
    return <StartLoadingScreen />;
  }

  const canEdit = !orgId || isOrgAdmin;

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {canEdit ? (
        <>
          <UploadLogoSection />
          <CompanySection />
        </>
      ) : (
        <MemberCompanyView />
      )}
    </div>
  );
}
