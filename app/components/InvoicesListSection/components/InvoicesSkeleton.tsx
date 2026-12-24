import { Skeleton } from "@/app/components/Skeleton";

export default function InvoicesSkeleton() {
  return (
    <li
      className="flex items-center justify-between rounded-lg border p-3 bg-white dark:bg-gray-900"
      aria-hidden="true"
    >
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-56" />
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-3 w-28" />
      </div>

      <div className="flex w-20 justify-end pr-[0.688rem]">
        <Skeleton rounded="full" className="h-8 w-8" />
      </div>
    </li>
  );
}

export const SKELETON_KEYS = ["sk1", "sk2", "sk3", "sk4", "sk5"];
