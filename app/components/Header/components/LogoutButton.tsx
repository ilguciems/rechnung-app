"use client";
import { LogOut } from "lucide-react";
import { useTimer } from "@/context/TimerContext";
import { useCloseMobileMenu } from "./MobileMenuContext";

export function LogoutButton({
  title,
  variant = "pill",
}: {
  title?: string;
  variant?: "pill" | "sidebar";
}) {
  const { handleLogout } = useTimer();
  const closeMobileMenu = useCloseMobileMenu();
  const onLogoutClick = async () => {
    closeMobileMenu?.();
    await handleLogout("manual");
  };

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        aria-label={title}
        title={title}
        onClick={onLogoutClick}
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
      >
        <LogOut className="h-[18px] w-[18px] shrink-0" />
        <span className="truncate">{title}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      className="p-2 cursor-pointer rounded-full bg-gray-200 hover:bg-gray-300 dark:hover:bg-gray-700 dark:bg-gray-900 flex items-center justify-between gap-2 transition-colors duration-300"
      onClick={onLogoutClick}
    >
      <span className="pl-2 text-sm text-black dark:text-gray-100">
        {title}
      </span>
      <LogOut className="w-6 h-6 shrink-0 dark:text-gray-100" />
    </button>
  );
}
