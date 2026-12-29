"use client";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { ConfirmationModal } from "@/app/components";
import { Skeleton } from "@/app/components/Skeleton";
import { cardClass } from "@/app/components/surface";
import { usePendingInvitations } from "@/hooks";

const INVITATION_SKELETON_KEYS = ["invite-1", "invite-2", "invite-3"];

function isExpired(expiresAt: string) {
  return new Date(expiresAt).getTime() < Date.now();
}

function timeLeft(
  expiresAt: string,
  t: ReturnType<typeof useTranslations<"organization.invitations">>,
) {
  const diff = new Date(expiresAt).getTime() - Date.now();

  if (diff <= 0) return t("expired");

  const hours = Math.floor(diff / 1000 / 60 / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return t("timeLeftDays", { days });
  if (hours > 0) return t("timeLeftHours", { hours });

  return t("timeLeftMinutes");
}

export default function PendingInvitationsList() {
  const t = useTranslations("organization.invitations");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const {
    data: invitations,
    isLoading,
    revokeInvitation,
  } = usePendingInvitations();

  if (isLoading) {
    return (
      <div aria-busy="true" className={cardClass}>
        <span role="status" className="sr-only">
          {t("loading")}
        </span>
        <Skeleton className="mb-6 h-8 w-56" />
        <div className="space-y-3">
          {INVITATION_SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 border-b border-gray-200 pb-3 last:border-b-0 dark:border-gray-700"
            >
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-8" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!invitations) return <div>{t("empty")}</div>;

  const handleRevoke = (id: string) => {
    revokeInvitation.mutate({ invitationId: id });
    setIsModalOpen(false);
  };

  return (
    <div className={cardClass}>
      <h3 className="mb-4 text-lg font-semibold">{t("pending")}</h3>
      <div className="grid grid-cols-5 border-b border-gray-200 py-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
        <span className="col-span-3 sm:col-span-2">{t("email")}</span>
        <span className="col-span-2 sm:col-span-1 text-right sm:text-left">
          {t("status")}
        </span>
        <span className="col-span-3 sm:col-span-1">{t("valid")}</span>
        <span className="col-span-2 sm:col-span-1 text-right">
          {t("action")}
        </span>
      </div>

      {invitations.map(({ id, email, role, expiresAt }) => {
        const expired = isExpired(expiresAt);

        return (
          <Fragment key={id}>
            <div className="grid grid-cols-5 items-center border-b border-gray-200 py-3 last:border-b-0 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800">
              <div className="col-span-3 sm:col-span-2 gap-1">
                <div className="text-sm font-medium">{email}</div>
                <div className="text-xs text-gray-400">
                  {role === "admin" ? t("adminRole") : t("memberRole")}
                </div>
              </div>

              <span
                className={`col-span-2 sm:col-span-1 text-sm text-right sm:text-left ${
                  expired ? "text-red-600" : "text-yellow-600"
                }`}
              >
                {expired ? t("expired") : t("pendingStatus")}
              </span>

              <span className="col-span-3 sm:col-span-1 text-sm text-gray-500">
                {timeLeft(expiresAt, t)}
              </span>

              <div className="col-span-2 sm:col-span-1 text-right">
                {!expired && (
                  <button
                    type="button"
                    title={t("revoke")}
                    onClick={() => setIsModalOpen(true)}
                    disabled={revokeInvitation.isPending}
                    className="p-2 rounded hover:bg-red-50 text-red-600 disabled:opacity-50"
                  >
                    <X className="w-6 h-6" />
                  </button>
                )}
              </div>
            </div>
            <ConfirmationModal
              isOpen={isModalOpen}
              onClose={() => setIsModalOpen(false)}
              onConfirm={() => handleRevoke(id)}
              tone="danger"
              title={t("revokeTitle")}
              description={t("revokeDescription")}
              confirmText={t("revokeConfirm")}
              isPending={revokeInvitation.isPending}
            />
          </Fragment>
        );
      })}
    </div>
  );
}
