"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCloseMobileMenu } from "./MobileMenuContext";

type Props = {
  href: string;
  icon?: React.ReactNode;
  text: string;
  title: string;
  /** `pill` for the mobile menu, `sidebar` for the desktop navigation. */
  variant?: "pill" | "sidebar";
};

const pillClasses = (isActive: boolean) =>
  `p-2 rounded-full flex items-center justify-between gap-2 transition-colors duration-100 ${
    isActive
      ? "bg-gray-950 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-300"
      : "bg-gray-200 dark:bg-gray-900 hover:bg-gray-300 dark:hover:bg-gray-700"
  }`;

const sidebarClasses = (isActive: boolean) =>
  `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? "bg-gray-950 text-white dark:bg-gray-100 dark:text-gray-900"
      : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700/60"
  }`;

export function NavLink({ href, icon, text, title, variant = "pill" }: Props) {
  const pathname = usePathname();
  const closeMobileMenu = useCloseMobileMenu();
  // `/` stays an exact match, otherwise every page would count as the dashboard.
  const isActive =
    href === "/"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "sidebar") {
    return (
      <Link
        title={title}
        aria-current={isActive ? "page" : undefined}
        className={sidebarClasses(isActive)}
        href={isActive ? "#" : href}
      >
        <span className="h-[18px] w-[18px] shrink-0">{icon}</span>
        <span className="min-w-0 truncate">{text}</span>
      </Link>
    );
  }

  return (
    <Link
      title={title}
      onClick={closeMobileMenu ?? undefined}
      className={pillClasses(isActive)}
      href={isActive ? "#" : href}
    >
      <span
        className={`pl-2 text-sm ${isActive ? "text-white dark:text-gray-900" : "text-black dark:text-white"}`}
      >
        {text}
      </span>
      <span
        className={`w-6 h-6 shrink-0 ${isActive ? "text-white dark:text-gray-900" : "text-black dark:text-white"}`}
      >
        {icon}
      </span>
    </Link>
  );
}
