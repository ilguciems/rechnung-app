import { getAuthData } from "@/lib/get-auth-data";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";
import { ORG_ADMIN_ROLES, type OrgRole } from "@/types/org-roles";

export type NavProps = {
  userId: string;
  orgId?: string;
  companyId?: string;
  isGlobalAdmin: boolean;
  isOrgAdmin: boolean;
};

/**
 * The role flags the navigation needs, resolved once for the header and the
 * sidebar. `getAuthData` is request-cached, so calling it in both places does
 * not add a query.
 */
export async function getNavProps(): Promise<NavProps | null> {
  const session = await getAuthData();

  if (!session) return null;

  return {
    userId: session.user.id,
    orgId: session.org?.id,
    companyId: session.org?.companyId,
    isGlobalAdmin: GLOBAL_ADMIN_ROLES.includes(session.user.role as GlobalRole),
    isOrgAdmin: ORG_ADMIN_ROLES.includes(session.org?.role as OrgRole),
  };
}
