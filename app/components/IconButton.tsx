import type { ComponentProps } from "react";

type IconButtonProps = Omit<ComponentProps<"button">, "type"> & {
  /** Accessible name for the icon-only control. */
  label: string;
  size?: "sm" | "md";
  variant?: "ghost" | "secondary";
};

const sizes = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
};

const variants = {
  ghost:
    "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100",
  secondary:
    "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700",
};

export function IconButton({
  label,
  size = "md",
  variant = "ghost",
  className = "",
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
