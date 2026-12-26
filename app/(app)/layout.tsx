import { redirect } from "next/navigation";
import { getAuthData } from "@/lib/get-auth-data";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";

/**
 * Shell for everything that needs an organization and its company. A verified
 * account without a company is sent to onboarding instead of seeing an empty
 * dashboard or a list that would fail with `noCompanyAssigned`.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAuthData();

  if (!session) redirect("/sign-in");

  if (!session.org?.companyId) {
    if (
      session.user.role &&
      GLOBAL_ADMIN_ROLES.includes(session.user.role as GlobalRole)
    ) {
      redirect("/admin");
    }

    redirect("/onboarding");
  }

  return children;
}
