import { LoadingState } from "./LoadingState";

type PageLoaderProps = {
  label: string;
  helper?: string;
  className?: string;
};

export default function PageLoader({
  label,
  helper,
  className = "",
}: PageLoaderProps) {
  return (
    <div
      className={`flex min-h-[50vh] items-center justify-center p-6 ${className}`}
    >
      <LoadingState label={label} helper={helper} />
    </div>
  );
}
