import {
  Handshake,
  Logs as LogsIcon,
  Mail,
  Settings,
  Users,
} from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Tabs } from "@/app/components";
import { getAuthData } from "@/lib/get-auth-data";
import {
  EmailTemplatesManager,
  Logs,
  MailJetConfigForm,
  MembershipList,
  NameForm,
  PendingInvitationsList,
  SendInviteForm,
} from "./components";

export default async function Admin() {
  const t = await getTranslations("organization.tabs");
  const session = await getAuthData();

  if (!session) {
    redirect("/sign-in");
  }

  if (session.org?.role !== "admin") {
    redirect("/");
  }

  const tabs = [
    {
      id: "members",
      label: t("members"),
      icon: <Users />,
      content: <MembershipList />,
    },
    {
      id: "invitations",
      label: t("invitations"),
      icon: <Handshake />,
      content: (
        <div className="space-y-4">
          <SendInviteForm />
          <PendingInvitationsList />
        </div>
      ),
    },
    {
      id: "settings",
      label: t("settings"),
      icon: <Settings />,
      content: (
        <div className="space-y-4">
          <NameForm />
          <MailJetConfigForm />
        </div>
      ),
    },
    {
      id: "templates",
      label: t("templates"),
      icon: <Mail />,
      content: <EmailTemplatesManager />,
    },
    {
      id: "logs",
      label: t("logs"),
      icon: <LogsIcon />,
      content: <Logs />,
    },
  ];

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      <Tabs tabs={tabs} />
    </div>
  );
}
