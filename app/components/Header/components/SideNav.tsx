import { Activity } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getNavProps } from "../nav-props";
import { LogoutButton } from "./LogoutButton";
import { NavItems } from "./NavItems";

/**
 * Desktop navigation, shown from `lg` upwards next to the page content. It
 * replaces the header links, so the header never has to grow with the number
 * of entries; below `lg` the mobile menu takes over. Pages without a session
 * get no sidebar at all.
 */
export async function SideNav() {
  const nav = await getNavProps();

  if (!nav) return null;

  const t = await getTranslations("header");

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-gray-50 p-3 lg:flex print:hidden dark:border-gray-700 dark:bg-gray-900">
      <Link
        href="/"
        className="mb-6 flex items-center px-2 pt-1 text-xl font-bold hover:underline"
      >
        I<Activity className="h-5 w-5" />
        voice
      </Link>

      <nav aria-label={t("navigation")} className="flex flex-col gap-1">
        <NavItems {...nav} variant="sidebar" />
      </nav>

      <div className="mt-auto border-t border-gray-200 pt-3 dark:border-gray-700">
        <LogoutButton variant="sidebar" title={t("logout")} />
      </div>
    </aside>
  );
}
