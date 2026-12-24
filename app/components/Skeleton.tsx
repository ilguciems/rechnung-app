import type { HTMLAttributes } from "react";

type SkeletonProps = HTMLAttributes<HTMLDivElement> & {
  rounded?: "lg" | "full" | "none";
};

const roundedClasses = {
  lg: "rounded-lg",
  full: "rounded-full",
  none: "",
};

export function Skeleton({
  rounded = "lg",
  className = "",
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-gray-200 motion-reduce:animate-none dark:bg-gray-700 ${roundedClasses[rounded]} ${className}`}
      {...props}
    />
  );
}
