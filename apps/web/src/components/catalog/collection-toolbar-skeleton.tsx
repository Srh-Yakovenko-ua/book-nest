"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { COLLECTION_CONTROL_SIZE, type CollectionSortWidth } from "./collection-control-size";
import { CollectionToolbar, type CollectionToolbarVariant } from "./collection-toolbar";

type CollectionToolbarSkeletonProps = {
  actions?: number;
  filters?: boolean;
  quickFilters?: number;
  results?: boolean;
  search?: boolean;
  sort?: boolean | CollectionSortWidth;
  variant: CollectionToolbarVariant;
  view?: boolean;
};

export function CollectionToolbarSkeleton({
  actions = 0,
  filters = false,
  quickFilters = 0,
  results = false,
  search = false,
  sort = false,
  variant,
  view = false,
}: CollectionToolbarSkeletonProps) {
  const t = useTranslations("common.collection.results");
  const sortWidth = sort === true ? "auto" : sort;
  const chipWidths = COLLECTION_CONTROL_SIZE.quickChipWidths;

  return (
    <CollectionToolbar
      actions={
        actions > 0
          ? Array.from({ length: actions }, (_, index) => (
              <Skeleton aria-hidden className={COLLECTION_CONTROL_SIZE.action} key={index} />
            ))
          : undefined
      }
      filters={
        filters ? (
          <Skeleton aria-hidden className={COLLECTION_CONTROL_SIZE.filterTrigger} />
        ) : undefined
      }
      quickFilters={
        quickFilters > 0 ? (
          <div
            aria-hidden
            className="flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:overflow-hidden"
          >
            {Array.from({ length: quickFilters }, (_, index) => (
              <Skeleton
                className={cn(
                  COLLECTION_CONTROL_SIZE.quickChip,
                  "shrink-0",
                  chipWidths[index % chipWidths.length],
                )}
                key={index}
              />
            ))}
          </div>
        ) : undefined
      }
      results={
        <>
          {results ? <Skeleton aria-hidden className={COLLECTION_CONTROL_SIZE.results} /> : null}
          <span className="sr-only" role="status">
            {t("loading")}
          </span>
        </>
      }
      search={
        search ? (
          <Skeleton
            aria-hidden
            className={cn(COLLECTION_CONTROL_SIZE.height, COLLECTION_CONTROL_SIZE.search)}
          />
        ) : undefined
      }
      sort={
        sortWidth === false ? undefined : (
          <Skeleton
            aria-hidden
            className={cn(
              COLLECTION_CONTROL_SIZE.height,
              COLLECTION_CONTROL_SIZE.sortTrigger,
              COLLECTION_CONTROL_SIZE.sortWidth[sortWidth],
            )}
          />
        )
      }
      variant={variant}
      view={
        view ? (
          <Skeleton
            aria-hidden
            className={cn(COLLECTION_CONTROL_SIZE.height, COLLECTION_CONTROL_SIZE.view)}
          />
        ) : undefined
      }
    />
  );
}
