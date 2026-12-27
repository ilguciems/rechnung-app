import { Skeleton } from "@/app/components/Skeleton";
import { cardClass } from "@/app/components/surface";

const PERIOD_CARDS = ["p1", "p2", "p3", "p4"];
const CURRENT_CARDS = ["c1", "c2", "c3"];
const AGING_ROWS = ["a1", "a2", "a3", "a4", "a5"];
const TABLE_ROWS = ["v1", "v2", "v3"];
const SIX_ARRAY = ["s1", "s2", "s3", "s4", "s5", "s6"];
const HEIGHTS = ["40%", "70%", "45%", "80%", "30%", "60%"];

const CardSkeleton = () => (
  <div className={`${cardClass} h-32`}>
    <Skeleton className="h-4 w-24 mb-4" />
    <Skeleton className="h-8 w-32" />
  </div>
);

const ChartCardSkeleton = () => (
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
);

const TableSkeleton = () => (
  <div className={cardClass}>
    <Skeleton className="mb-6 h-6 w-44" />
    <div className="space-y-3">
      {TABLE_ROWS.map((key) => (
        <div key={key} className="flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  </div>
);

const RankedListSkeleton = () => (
  <div className={cardClass}>
    <Skeleton className="h-6 w-44 mb-6" />
    <div className="space-y-3">
      {AGING_ROWS.map((key) => (
        <div key={key} className="space-y-1.5">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  </div>
);

export function StatisticsSkeleton() {
  return (
    <div className="space-y-8" aria-hidden="true">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {PERIOD_CARDS.map((key) => (
            <CardSkeleton key={key} />
          ))}
        </div>
        <ChartCardSkeleton />
        <ChartCardSkeleton />
        <TableSkeleton />
        <TableSkeleton />
        <RankedListSkeleton />
        <TableSkeleton />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-44" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {CURRENT_CARDS.map((key) => (
            <CardSkeleton key={key} />
          ))}
        </div>
        <RankedListSkeleton />
      </div>
    </div>
  );
}
