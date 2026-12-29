"use client";

import { useTranslations } from "next-intl";
import PendingInvitationsList from "./PendingInvitationsList";
import SendInviteForm from "./SendInviteForm";
import { TabHeader } from "./TabHeader";

export function InvitationsTab() {
  const t = useTranslations("organization.invitations");

  return (
    <div className="space-y-4">
      <TabHeader title={t("title")} description={t("description")} />
      <SendInviteForm />
      <PendingInvitationsList />
    </div>
  );
}
