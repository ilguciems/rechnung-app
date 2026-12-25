"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/hooks";

type Props = {
  serverOrgId?: string;
  serverCompanyId?: string;
  children: React.ReactNode;
};

/**
 * Refreshes the server-rendered navigation once a membership or company that
 * was created during this page visit shows up in the client session query.
 */
export function NavLinkGuard({
  serverOrgId,
  serverCompanyId,
  children,
}: Props) {
  const { orgId, companyId, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const orgAppeared = !serverOrgId && orgId;
    const companyAppeared = !serverCompanyId && companyId;

    if (orgAppeared || companyAppeared) {
      router.refresh();
    }
  }, [orgId, companyId, serverOrgId, serverCompanyId, isLoading, router]);

  return <>{children}</>;
}
