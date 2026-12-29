"use client";

import { Ban, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ConfirmationModal } from "@/app/components";
import { Skeleton } from "@/app/components/Skeleton";
import {
  linkClass,
  listCardClass,
  outlineCardClass,
} from "@/app/components/surface";
import { useAuth, useMembership } from "@/hooks";
import { TabHeader } from "./TabHeader";

const MEMBER_SKELETON_KEYS = ["member-1", "member-2", "member-3"];

export default function MembershipList() {
  const t = useTranslations("organization.members");
  const {
    data: memberships,
    isLoading,
    changeRole,
    deleteMembership,
  } = useMembership();
  const { session, orgId } = useAuth();

  const roleLabels = useMemo(
    () => ({
      admin: t("admin"),
      member: t("member"),
    }),
    [t],
  );

  const [modalConfig, setModalConfig] = useState<{
    type: "role" | "delete";
    userId: string;
    userName: string;
    currentVal?: string | undefined | null | boolean;
  } | null>(null);

  const closeAndReset = () => {
    setModalConfig(null);
  };

  const handleConfirm = () => {
    if (!modalConfig) return;

    if (modalConfig.type === "role") {
      const newRole = modalConfig.currentVal === "admin" ? "member" : "admin";
      changeRole.mutate(
        { userId: modalConfig.userId, role: newRole },
        { onSuccess: closeAndReset },
      );
    } else {
      deleteMembership.mutate(
        {
          userId: modalConfig.userId,
        },
        { onSuccess: closeAndReset },
      );
    }
  };

  const header = (
    <TabHeader title={t("title")} description={t("description")} />
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {header}
        <ul
          aria-busy="true"
          aria-label={t("loading")}
          className={`${listCardClass} divide-y divide-gray-200 dark:divide-gray-700`}
        >
          {MEMBER_SKELETON_KEYS.map((key) => (
            <li key={key} className="grid grid-cols-4 items-center gap-4 p-4">
              <div className="col-span-4 flex flex-col gap-2 sm:col-span-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Skeleton className="h-5 w-16" />
              </div>
              <div className="col-span-2 flex justify-end gap-2 sm:col-span-1">
                <Skeleton className="h-8 w-8" />
                <Skeleton className="h-8 w-8" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (memberships?.length === 1) {
    return (
      <div className="space-y-4">
        {header}
        <div className={outlineCardClass}>
          {t.rich("empty", {
            link: (chunks) => (
              <Link
                href={`/organization/${orgId}/admin?tab=invitations`}
                className={linkClass}
              >
                {chunks}
              </Link>
            ),
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header}
      <ul
        className={`${listCardClass} relative divide-y divide-gray-200 dark:divide-gray-700`}
      >
        {memberships?.map(({ role, user }) => {
          const isAdmin = role === "admin";
          if (user.id === session?.user.id) return null;
          return (
            <li
              key={user.id}
              className="grid grid-cols-4 gap-4 p-4 items-center hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <div className="col-span-4 sm:col-span-2">
                <div className="text-sm font-medium">{user.name}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {user.email}
                </div>
              </div>

              <div className={`text-sm font-medium col-span-2 sm:col-span-1 `}>
                <span
                  title={roleLabels[role as keyof typeof roleLabels] ?? role}
                  className={`w-fit px-2 py-0.5 rounded text-[12px] font-bold uppercase ${
                    isAdmin
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                      : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200"
                  }`}
                >
                  {roleLabels[role as keyof typeof roleLabels] ?? role}
                </span>
              </div>
              <div className="text-sm font-medium col-span-2 sm:col-span-1 text-right">
                <button
                  type="button"
                  title={isAdmin ? t("removeAdmin") : t("makeAdmin")}
                  onClick={() =>
                    setModalConfig({
                      type: "role",
                      userName: user.name,
                      userId: user.id,
                      currentVal: role,
                    })
                  }
                  disabled={
                    changeRole.isPending || user.id === session?.user.id
                  }
                  className="p-2 rounded hover:bg-gray-100 text-gray-600 dark:hover:bg-gray-600"
                >
                  {role === "admin" ? (
                    <ShieldAlert className="w-6 h-6 text-amber-600" />
                  ) : (
                    <ShieldCheck className="w-6 h-6 text-gray-700 dark:text-gray-300" />
                  )}
                </button>
                <button
                  type="button"
                  title={t("leave")}
                  onClick={() =>
                    setModalConfig({
                      type: "delete",
                      userId: user.id,
                      userName: user.name,
                    })
                  }
                  disabled={
                    deleteMembership.isPending || user.id === session?.user.id
                  }
                  className="p-2 rounded hover:bg-gray-100 text-gray-600 dark:hover:bg-gray-600"
                >
                  <Ban className="w-6 h-6 text-red-600" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmationModal
        isOpen={!!modalConfig}
        title={
          modalConfig?.type === "role" ? t("changeRole") : t("endMembership")
        }
        description={
          modalConfig?.type === "role"
            ? t("changeRoleConfirm", { name: modalConfig?.userName ?? "" })
            : t("endMembershipConfirm", { name: modalConfig?.userName ?? "" })
        }
        isPending={changeRole.isPending || deleteMembership.isPending}
        tone={modalConfig?.type === "delete" ? "danger" : "default"}
        onClose={() => setModalConfig(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
