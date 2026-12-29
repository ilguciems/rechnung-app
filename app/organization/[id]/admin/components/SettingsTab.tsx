"use client";

import { useTranslations } from "next-intl";
import MailJetConfigForm from "./MailjetConfigForm";
import NameForm from "./NameForm";
import { TabHeader } from "./TabHeader";

export function SettingsTab() {
  const t = useTranslations("organization.settings");

  return (
    <div className="space-y-4">
      <TabHeader title={t("title")} description={t("description")} />
      <NameForm />
      <MailJetConfigForm />
    </div>
  );
}
