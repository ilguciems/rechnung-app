import { Activity } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  HeaderTimer,
  LanguageSwitcher,
  LogoutButton,
  MobileMenu,
  NavItems,
  NotificationBell,
  ThemeToggle,
} from "./components";
import { getNavProps } from "./nav-props";

export default async function Header() {
  const nav = await getNavProps();
  const t = await getTranslations("header");

  return (
    <header className="sticky top-0 z-200">
      <div className="flex min-h-14 items-center justify-between gap-1 bg-gray-100 px-2 py-2 shadow-xl min-[400px]:gap-2 min-[400px]:px-4 dark:bg-gray-800">
        {!nav && (
          <>
            <Link href="/">
              <h1 className="flex items-center text-xl font-bold hover:underline min-[400px]:text-2xl">
                I<Activity />
                voice
              </h1>
            </Link>
            <span className="flex items-center gap-2">
              <ThemeToggle /> <LanguageSwitcher />
            </span>
          </>
        )}
        {nav && (
          <>
            {/* Below `lg` the sidebar is hidden, so the brand lives here. */}
            <Link href="/" className="lg:hidden">
              <h1 className="flex items-center text-base font-bold hover:underline min-[400px]:text-xl">
                I<Activity />
                voice
              </h1>
            </Link>
            <div className="ml-auto flex items-center gap-1 min-[400px]:gap-2">
              <HeaderTimer />
              <NotificationBell />
              <ThemeToggle />
              <LanguageSwitcher />
              <MobileMenu>
                <NavItems {...nav} variant="pill" />
                <LogoutButton title={t("logout")} />
              </MobileMenu>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
