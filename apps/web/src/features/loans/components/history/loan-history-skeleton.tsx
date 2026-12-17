import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_ROW_COUNT = 5;

export function LoanHistoryListSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3">
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <div
          className="@container/history-row flex items-stretch gap-3 rounded-xl border border-border bg-card p-3 shadow-card sm:gap-3.5"
          key={index}
        >
          <Skeleton className="aspect-2/3 w-16 shrink-0 self-start rounded-lg sm:w-20" />

          <div className="flex min-w-0 flex-1 flex-col gap-3 @3xl/history-row:flex-row @3xl/history-row:items-stretch @3xl/history-row:gap-4">
            <div className="flex min-w-0 flex-col gap-1.5 @3xl/history-row:w-56 @3xl/history-row:shrink-0">
              <Skeleton className="h-4.5 w-4/5" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-7 w-28" />
            </div>

            <div className="hidden w-px self-stretch bg-border @3xl/history-row:block" />

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-1/3" />
            </div>

            <div className="hidden w-px self-stretch bg-border @3xl/history-row:block" />

            <Skeleton className="h-14 w-44 self-start rounded-lg @3xl/history-row:w-52 @3xl/history-row:shrink-0" />
          </div>

          <Skeleton className="size-8 shrink-0 self-start" />
        </div>
      ))}
    </div>
  );
}
