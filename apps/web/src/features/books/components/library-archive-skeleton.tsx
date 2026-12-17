import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { LibraryViewMode } from "../model/library-query";

export const LIBRARY_ARCHIVE_LAYOUT = {
  grid: "grid grid-cols-2 gap-5 max-sm:gap-3 xl:grid-cols-3",
  list: "flex flex-col gap-2.5",
  skeletonCount: 8,
  staggerMaxMs: 360,
  staggerStepMs: 45,
} as const;

const SKELETON_ENTER =
  "motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in";

export function LibraryArchiveSkeleton({ view }: { view: LibraryViewMode }) {
  const placeholders = Array.from(
    { length: LIBRARY_ARCHIVE_LAYOUT.skeletonCount },
    (_, index) => index,
  );

  if (view === "list") {
    return (
      <div aria-busy className={LIBRARY_ARCHIVE_LAYOUT.list}>
        {placeholders.map((index) => (
          <div
            className={SKELETON_ENTER}
            key={index}
            style={{ animationDelay: staggerDelay(index) }}
          >
            <BookRowSkeleton />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div aria-busy className={LIBRARY_ARCHIVE_LAYOUT.grid}>
      {placeholders.map((index) => (
        <div
          className={cn("grid", SKELETON_ENTER)}
          key={index}
          style={{ animationDelay: staggerDelay(index) }}
        >
          <BookCardSkeleton />
        </div>
      ))}
    </div>
  );
}

export function staggerDelay(index: number): string {
  const { staggerMaxMs, staggerStepMs } = LIBRARY_ARCHIVE_LAYOUT;
  return `${Math.min(index * staggerStepMs, staggerMaxMs)}ms`;
}

function BookCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <Skeleton className="aspect-3/4 w-full rounded-none" />
      <div className="flex flex-col gap-2 p-4">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="mt-1 h-5 w-24 rounded-full max-sm:hidden" />
        <div className="mt-1 flex items-center gap-1.5 max-sm:hidden">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function BookRowSkeleton() {
  return (
    <div className="flex min-h-38 items-stretch gap-3.5 rounded-xl border border-border bg-card p-3 shadow-card">
      <Skeleton className="w-24 shrink-0 rounded-lg max-sm:aspect-2/3 max-sm:w-16 max-sm:self-start" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-1">
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
        <Skeleton className="h-3 w-1/4" />
        <div className="mt-auto flex items-center gap-1.5">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full max-sm:hidden" />
        </div>
      </div>
    </div>
  );
}
