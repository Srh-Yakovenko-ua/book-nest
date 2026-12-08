import { Skeleton } from "@/components/ui/skeleton";

const RELATIONSHIP_GROUP_CARD_SKELETON = {
  rowCount: 2,
} as const;

export function RelationshipGroupCardSkeleton() {
  return (
    <div className="flex w-full flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="flex flex-col gap-1">
        {Array.from({ length: RELATIONSHIP_GROUP_CARD_SKELETON.rowCount }, (_, index) => (
          <div className="flex items-start gap-3 p-2" key={index}>
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3.5 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
