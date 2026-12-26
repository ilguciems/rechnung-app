"use client";

import {
  BookText,
  Building2,
  ChartColumnBig,
  LayoutDashboard,
  ShieldUser,
  UserRoundCog,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { APP_ROUTES } from "@/lib/app-routes";
import type { NavProps } from "../nav-props";
import { NavLink } from "./NavLink";
import { NavLinkGuard } from "./NavLinkGuard";

type Props = NavProps & {
  variant: "pill" | "sidebar";
};

/** The navigation entries shared by the desktop sidebar and the mobile menu. */
export function NavItems({
  variant,
  orgId,
  companyId,
  isGlobalAdmin,
  isOrgAdmin,
}: Props) {
  const t = useTranslations("header");
  const hasCompany = Boolean(orgId && companyId);

  return (
    <NavLinkGuard serverOrgId={orgId} serverCompanyId={companyId}>
      {hasCompany ? (
        <>
          <NavLink
            href={APP_ROUTES.DASHBOARD}
            title={t("dashboard")}
            icon={<LayoutDashboard />}
            text={t("dashboard")}
            variant={variant}
          />
          <NavLink
            href={APP_ROUTES.INVOICES}
            title={t("invoices")}
            icon={<BookText />}
            text={t("invoices")}
            variant={variant}
          />
          {isOrgAdmin && (
            <NavLink
              href={APP_ROUTES.STATISTICS}
              title={t("statistics")}
              icon={<ChartColumnBig />}
              text={t("statistics")}
              variant={variant}
            />
          )}
          <NavLink
            href={APP_ROUTES.COMPANY}
            title={t("company")}
            icon={<Building2 />}
            text={t("company")}
            variant={variant}
          />
        </>
      ) : (
        !isGlobalAdmin && (
          <NavLink
            href={APP_ROUTES.ONBOARDING}
            title={t("onboarding")}
            icon={<Building2 />}
            text={t("onboarding")}
            variant={variant}
          />
        )
      )}
      <NavLink
        href={APP_ROUTES.PROFILE}
        title={t("profile")}
        icon={<UserRoundCog />}
        text={t("profile")}
        variant={variant}
      />
      {isGlobalAdmin && (
        <NavLink
          href={APP_ROUTES.ADMIN}
          title={t("adminGlobal")}
          icon={<ShieldUser />}
          text={t("adminGlobal")}
          variant={variant}
        />
      )}
      {isOrgAdmin && orgId && (
        <NavLink
          href={APP_ROUTES.ORGANIZATION_ADMIN(orgId)}
          title={t("adminOrg")}
          icon={<ShieldUser />}
          text={t("adminOrg")}
          variant={variant}
        />
      )}
    </NavLinkGuard>
  );
}
