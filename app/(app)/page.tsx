import { redirect } from "next/navigation";
import { DashboardSection } from "@/app/components";
import { getAuthData } from "@/lib/get-auth-data";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";

export default async function DashboardPage() {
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
      <DashboardSection />
    </div>
  );
}
