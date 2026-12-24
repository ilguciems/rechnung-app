import { Skeleton } from "@/app/components/Skeleton";

const SkeletonLoader = () => {
  return (
    <li
      className="grid grid-cols-6 gap-4 p-4 items-center border-b border-gray-100 last:border-b-0 dark:border-gray-800"
      aria-hidden="true"
    >
      <div className="col-span-4 sm:col-span-2 flex flex-col gap-1">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <div className="col-span-2 sm:col-span-1 flex flex-col gap-1 items-end sm:items-start">
        <Skeleton className="h-5 w-16" />
      </div>
      <div className="col-span-4 sm:col-span-2 flex flex-col gap-1">
        <Skeleton className="h-5 w-24" />
      </div>
      <div className="col-span-2 sm:col-span-1 flex justify-end gap-2">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-8 w-8" />
      </div>
    </li>
  );
};

export default SkeletonLoader;
