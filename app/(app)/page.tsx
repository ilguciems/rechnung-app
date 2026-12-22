import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAuthData } from "@/lib/get-auth-data";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const session = await getAuthData();

  if (!session) redirect("/sign-in");

  if (
    session.user.role &&
    GLOBAL_ADMIN_ROLES.includes(session.user.role as GlobalRole)
  ) {
    redirect("/admin");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-gray-600 dark:text-gray-300">{t("empty")}</p>
    </div>
  );
}
