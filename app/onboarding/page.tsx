import { redirect } from "next/navigation";
import { Onboarding } from "@/app/components";
import { getAuthData } from "@/lib/get-auth-data";
import { prisma } from "@/lib/prisma-client";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";

export default async function OnboardingPage() {
  const session = await getAuthData();

  if (!session) redirect("/sign-in");

  if (
    session.user.role &&
    GLOBAL_ADMIN_ROLES.includes(session.user.role as GlobalRole)
  ) {
    redirect("/admin");
  }

  if (session.org?.companyId) redirect("/");

  const pendingInvite = session.org
    ? null
    : await prisma.organizationInvite.findFirst({
        where: {
          email: session.user.email,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

  return (
    <Onboarding
      hasPendingInvite={!!pendingInvite}
      userName={session.user.name}
    />
  );
}
