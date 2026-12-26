import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cardClass, linkClass } from "@/app/components/surface";
import { APP_ROUTES } from "@/lib/app-routes";
import { formatDate } from "@/lib/format-date";
import { getAuthData } from "@/lib/get-auth-data";
import {
  GLOBAL_ADMIN_ROLES,
  GlobalRole,
  type GlobalValidRole,
} from "@/types/global-roles";
import EditNameModal from "./components/EditNameModal";
import ResetPasswordForm from "./components/ResetPasswordForm";

const KNOWN_GLOBAL_ROLES = Object.values(GlobalRole) as string[];

const Detail = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div className="space-y-1">
    <dt className="text-xs font-medium uppercase tracking-wide text-gray-600 dark:text-gray-300">
      {label}
    </dt>
    <dd className="wrap-break-word text-sm text-gray-900 dark:text-gray-100">
      {children}
    </dd>
  </div>
);

export default async function Profile() {
  const t = await getTranslations("profile");
  const session = await getAuthData();

  if (!session) {
    redirect("/sign-in");
  }

  const { user, org } = session;
  // The role column is a plain string; an unknown value would break the
  // message lookup, so only the roles the app knows are rendered.
  const globalRole =
    user.role && KNOWN_GLOBAL_ROLES.includes(user.role)
      ? (user.role as GlobalValidRole)
      : null;
  const isGlobalAdmin = globalRole
    ? GLOBAL_ADMIN_ROLES.includes(globalRole)
    : false;
  const needsCompany = !org?.companyId && !isGlobalAdmin;

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {needsCompany && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-gray-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-gray-200">
          <p>{t("setupCompanyHint")}</p>
          <Link
            href={APP_ROUTES.ONBOARDING}
            className={`mt-2 inline-block ${linkClass}`}
          >
            {t("setupCompany")}
          </Link>
        </section>
      )}
      <section aria-labelledby="profile-details-heading" className={cardClass}>
        <h1
          id="profile-details-heading"
          className="text-2xl font-semibold text-gray-900 dark:text-white"
        >
          {t("title")}
        </h1>
        <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Detail label={t("name")}>
            <span className="flex flex-wrap items-center gap-3">
              {user.name}
              <EditNameModal name={user.name} />
            </span>
          </Detail>
          <Detail label={t("email")}>{user.email}</Detail>
          {org && <Detail label={t("organization")}>{org.name}</Detail>}
          {globalRole && (
            <Detail label={t("role")}>{t(`roles.global.${globalRole}`)}</Detail>
          )}
          {org && (
            <Detail label={t("orgRole")}>{t(`roles.org.${org.role}`)}</Detail>
          )}
          {user.createdAt && (
            <Detail label={t("memberSince")}>
              {formatDate(user.createdAt)}
            </Detail>
          )}
        </dl>
      </section>
      <ResetPasswordForm />
    </div>
  );
}
