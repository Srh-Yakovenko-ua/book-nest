import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

const RELATIONSHIP_GROUP_CARD_SKELETON = {
  rowCount: 2,
} as const;

export function RelationshipGroupCardSkeleton() {
  return (
    <div className="flex w-full flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-3 py-1">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
        <Skeleton className="size-4 shrink-0 rounded-sm" />
      </div>
      <Separator />
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: RELATIONSHIP_GROUP_CARD_SKELETON.rowCount }, (_, index) => (
          <div className="flex items-start gap-2.5 py-1.5" key={index}>
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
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
