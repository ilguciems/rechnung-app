import { Skeleton } from "@/app/components/Skeleton";
import { cardClass, insetCardClass } from "@/app/components/surface";

const CARD_KEYS = ["card-1", "card-2", "card-3", "card-4"];
const ROW_KEYS = ["row-1", "row-2", "row-3", "row-4", "row-5"];

export default function DashboardSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-32" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {CARD_KEYS.map((key) => (
          <div key={key} className={cardClass}>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-8 w-32" />
            <Skeleton className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>

      <div className={`${cardClass} space-y-3`}>
        <Skeleton className="h-6 w-44" />
        {ROW_KEYS.map((key) => (
          <div
            key={key}
            className={`${insetCardClass} flex items-center justify-between gap-3 p-4`}
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
            <Skeleton className="h-4 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
