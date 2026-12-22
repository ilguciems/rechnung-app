"use client";

import { useEffect, useRef, useState } from "react";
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
  const [isEditing, setIsEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditingRef = useRef(false);

  useEffect(() => {
    if (wasEditingRef.current && !isEditing) {
      editButtonRef.current?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  if (isAuthLoading || isCompanyLoading || !company) {
    return <StartLoadingScreen />;
  }

  const canEdit = !orgId || isOrgAdmin;
  const stopEditing = () => setIsEditing(false);

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {!canEdit && <MemberCompanyView company={company} />}
      {canEdit && !isEditing && (
        <MemberCompanyView
          company={company}
          onEdit={() => setIsEditing(true)}
          editButtonRef={editButtonRef}
        />
      )}
      {canEdit && isEditing && (
        <>
          <UploadLogoSection />
          <CompanySection onCancel={stopEditing} onSaved={stopEditing} />
        </>
      )}
    </div>
  );
}
