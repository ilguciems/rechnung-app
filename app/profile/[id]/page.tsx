import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cardClass } from "@/app/components/surface";
import { APP_ROUTES } from "@/lib/app-routes";
import { formatDateTime } from "@/lib/format-date";
import { getAuthData } from "@/lib/get-auth-data";
import { GLOBAL_ADMIN_ROLES, type GlobalRole } from "@/types/global-roles";
import ResetPasswordForm from "./components/ResetPasswordForm";

const ItemWrapper = ({
  children,
  item,
}: {
  children: React.ReactNode;
  item: string;
}) => (
  <p className="text-sm text-gray-800 dark:text-gray-200">
    <span className="font-semibold">{item}:</span> {children}
  </p>
);

export default async function Profile({ params }: { params: { id: string } }) {
  const t = await getTranslations("profile");
  const session = await getAuthData();

  const { id: paramsId } = await params;

  if (!session) {
    redirect("/sign-in");
  }

  if (session.user.id !== paramsId) {
    redirect("/");
  }

  const userName = session?.user.name;
  const userEmail = session?.user.email;
  const userId = session?.user.id;
  const userRole = session?.user.role || "-";
  const orgRole = session?.org?.role || "-";
  const createdAt = (session?.user.createdAt as Date) || 0;
  const updatedAt = (session?.user.updatedAt as Date) || 0;
  const isGlobalAdmin =
    !!session.user.role &&
    GLOBAL_ADMIN_ROLES.includes(session.user.role as GlobalRole);
  const needsCompany = !session.org?.companyId && !isGlobalAdmin;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      {needsCompany && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-gray-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-gray-200">
          <p>{t("setupCompanyHint")}</p>
          <Link
            href={APP_ROUTES.ONBOARDING}
            className="mt-2 inline-block font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {t("setupCompany")}
          </Link>
        </section>
      )}
      <section className={cardClass}>
        <div className="grid grid-cols-1 gap-3 max-w-md mx-auto">
          <h1 className="text-2xl mb-6">{t("title")}</h1>
          <ItemWrapper item={t("name")}>{userName}</ItemWrapper>
          <ItemWrapper item={t("email")}>{userEmail}</ItemWrapper>
          <ItemWrapper item={t("globalRole")}>{userRole}</ItemWrapper>
          <ItemWrapper item={t("orgRole")}>{orgRole}</ItemWrapper>
          <ItemWrapper item={t("id")}>{userId}</ItemWrapper>
          <ItemWrapper item={t("createdAt")}>
            {formatDateTime(createdAt)}
          </ItemWrapper>
          <ItemWrapper item={t("updatedAt")}>
            {formatDateTime(updatedAt)}
          </ItemWrapper>
        </div>
      </section>
      <ResetPasswordForm />
    </div>
  );
}
