import { Skeleton } from "@/app/components/Skeleton";
import { insetCardClass } from "@/app/components/surface";

export default function InvoicesSkeleton() {
  return (
    <li
      className={`${insetCardClass} flex min-h-[11.875rem] items-center justify-between p-4 sm:min-h-0`}
      aria-hidden="true"
    >
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
      </div>

      <div className="flex w-20 justify-end pr-[0.688rem]">
        <Skeleton rounded="full" className="h-8 w-8" />
      </div>
    </li>
  );
}

export const SKELETON_KEYS = ["sk1", "sk2", "sk3", "sk4", "sk5"];
