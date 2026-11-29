"use client";

import { BookText, ShieldUser, UserRoundCog } from "lucide-react";
import { useTranslations } from "next-intl";
import type { NavProps } from "../nav-props";
import { NavLink } from "./NavLink";
import { NavLinkGuard } from "./NavLinkGuard";

type Props = NavProps & {
  variant: "pill" | "sidebar";
};

/** The navigation entries shared by the desktop sidebar and the mobile menu. */
export function NavItems({
  variant,
  userId,
  orgId,
  isGlobalAdmin,
  isOrgAdmin,
}: Props) {
  const t = useTranslations("header");

  return (
    <>
      <NavLinkGuard serverOrgId={orgId}>
        {orgId && (
          <NavLink
            href="/"
            title={t("invoices")}
            icon={<BookText />}
            text={t("invoices")}
            variant={variant}
          />
        )}
      </NavLinkGuard>
      <NavLink
        href={`/profile/${userId}`}
        title={t("profile")}
        icon={<UserRoundCog />}
        text={t("profile")}
        variant={variant}
      />
      {isGlobalAdmin && (
        <NavLink
          href="/admin"
          title={t("adminGlobal")}
          icon={<ShieldUser />}
          text={t("adminGlobal")}
          variant={variant}
        />
      )}
      {isOrgAdmin && (
        <NavLink
          href={`/organization/${orgId}/admin`}
          title={t("adminOrg")}
          icon={<ShieldUser />}
          text={t("adminOrg")}
          variant={variant}
        />
      )}
    </>
  );
}
