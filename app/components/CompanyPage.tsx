"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { useAuth, useCompany } from "@/hooks";
import { APP_ROUTES } from "@/lib/app-routes";
import {
  CompanySection,
  ConfirmationModal,
  MemberCompanyView,
  PageLoader,
} from "./";

type PendingLeave = { type: "cancel" } | { type: "navigate"; href: string };

export default function CompanyPage() {
  const { data: company, isLoading: isCompanyLoading } = useCompany();
  const { isOrgAdmin, orgId, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("company");
  const [editParam, setEditParam] = useQueryState(
    "edit",
    parseAsStringLiteral(["1"] as const).withOptions({
      history: "replace",
      scroll: false,
    }),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditingRef = useRef(false);

  const canEdit = !orgId || isOrgAdmin;
  const isEditing = canEdit && editParam === "1";

  useEffect(() => {
    if (wasEditingRef.current && !isEditing) {
      editButtonRef.current?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) setIsDirty(false);
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing || !isDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isEditing, isDirty]);

  useEffect(() => {
    if (!isEditing || !isDirty) return;

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setPendingLeave({
        type: "navigate",
        href: `${url.pathname}${url.search}${url.hash}`,
      });
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [isEditing, isDirty]);

  if (isAuthLoading || isCompanyLoading || !company) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <PageLoader label={t("loading")} />
      </div>
    );
  }

  const stopEditing = () => {
    setIsDirty(false);
    void setEditParam(null);
  };

  const requestCancel = () => {
    if (isDirty) {
      setPendingLeave({ type: "cancel" });
      return;
    }

    stopEditing();
  };

  const confirmLeave = () => {
    const pending = pendingLeave;
    if (!pending) return;

    setPendingLeave(null);

    if (pending.type === "cancel") {
      stopEditing();
      return;
    }

    setIsDirty(false);
    router.push(pending.href);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {!canEdit && <MemberCompanyView company={company} />}
      {canEdit && !isEditing && (
        <MemberCompanyView
          company={company}
          onEdit={() => void setEditParam("1")}
          editButtonRef={editButtonRef}
          onEditLogo={() => router.push(APP_ROUTES.COMPANY_LOGO)}
        />
      )}
      {canEdit && isEditing && (
        <CompanySection
          onCancel={requestCancel}
          onSaved={stopEditing}
          onDirtyChange={setIsDirty}
        />
      )}
      <ConfirmationModal
        isOpen={!!pendingLeave}
        onClose={() => setPendingLeave(null)}
        onConfirm={confirmLeave}
        tone="danger"
        title={t("leaveConfirm.title")}
        description={t("leaveConfirm.description")}
        confirmText={t("leaveConfirm.discard")}
        cancelText={t("leaveConfirm.keepEditing")}
      />
    </div>
  );
}
