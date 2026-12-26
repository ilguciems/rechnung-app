import { Loader2 } from "lucide-react";

const sizes = {
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-8 w-8",
};

type LoadingStateProps = {
  label: string;
  helper?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function LoadingState({
  label,
  helper,
  size = "md",
  className = "",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2 text-center ${className}`}
    >
      <Loader2
        className={`${sizes[size]} animate-spin text-gray-700 motion-reduce:animate-none dark:text-gray-200`}
        aria-hidden="true"
      />
      <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
        {label}
      </p>
      {helper && (
        <p className="text-xs text-gray-600 dark:text-gray-400">{helper}</p>
      )}
    </div>
  );
}
