"use client";

import { useTranslations } from "next-intl";

import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { PublishersViewMode } from "../model/publisher-query";

const PUBLISHERS_SKELETON = {
  cardCount: 6,
  cardStatCount: 3,
  rowStatCount: 6,
} as const;

type PublishersSkeletonProps = {
  gridColumns: string;
  loadingAnnouncer: CollectionLoadingAnnouncer;
  view: PublishersViewMode;
};

export function PublishersSkeleton({
  gridColumns,
  loadingAnnouncer,
  view,
}: PublishersSkeletonProps) {
  const t = useTranslations("publishers.results");
  const announcesLoading = loadingAnnouncer === "content";

  return (
    <>
      {announcesLoading ? (
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      ) : null}
      <div
        aria-busy
        className={view === "list" ? "flex flex-col gap-3" : cn("grid gap-5", gridColumns)}
      >
        {Array.from({ length: PUBLISHERS_SKELETON.cardCount }, (_, index) =>
          view === "list" ? (
            <PublisherRowSkeleton key={index} />
          ) : (
            <PublisherCardSkeleton key={index} />
          ),
        )}
      </div>
    </>
  );
}

function PublisherCardSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Skeleton className="size-10 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex h-10 flex-col justify-center gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="flex h-5 items-center">
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      </div>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <Skeleton className="h-6 w-12" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-border/60 border-y border-border/60 py-2">
        {Array.from({ length: PUBLISHERS_SKELETON.cardStatCount }, (_, index) => (
          <div className="flex flex-col gap-0.5 px-2 first:pl-0 last:pr-0" key={index}>
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-5 w-1/3" />
          </div>
        ))}
      </div>
      <div className="flex h-4 items-center">
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

function PublisherRowSkeleton() {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card lg:flex-row lg:items-center lg:gap-6">
      <div className="flex min-w-0 items-start gap-3 lg:w-64 lg:shrink-0">
        <Skeleton className="size-10 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex h-5 items-center">
            <Skeleton className="h-4 w-3/5" />
          </div>
          <div className="flex h-5 items-center">
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6 lg:items-center">
        {Array.from({ length: PUBLISHERS_SKELETON.rowStatCount }, (_, index) => (
          <div className="flex min-w-0 flex-col gap-0.5" key={index}>
            <div className="flex h-4 items-center">
              <Skeleton className="h-2.5 w-3/5" />
            </div>
            <Skeleton className="h-5 w-2/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
