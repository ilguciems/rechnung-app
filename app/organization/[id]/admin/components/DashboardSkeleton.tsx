import { Skeleton } from "@/app/components/Skeleton";
import { cardClass } from "@/app/components/surface";

const TOP_FOUR_ARRAY = ["t1", "t2", "t3", "t4"];
const SIX_ARRAY = ["s1", "s2", "s3", "s4", "s5", "s6"];
const HEIGHTS = ["40%", "70%", "45%", "80%", "30%", "60%"];

export function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-hidden="true">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {TOP_FOUR_ARRAY.map((key) => (
          <div key={key} className={`${cardClass} h-32`}>
            <Skeleton className="h-4 w-24 mb-4" />
            <Skeleton className="h-8 w-32" />
          </div>
        ))}
      </div>
      <div className={cardClass}>
        <Skeleton className="h-6 w-48 mb-6" />
        <div className="h-80 w-full bg-gray-50 dark:bg-gray-900 rounded-xl flex items-end justify-between p-6 gap-4">
          {SIX_ARRAY.map((key) => (
            <Skeleton
              key={key}
              rounded="none"
              className="w-full rounded-t-lg"
              style={{ height: HEIGHTS[SIX_ARRAY.indexOf(key)] }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
