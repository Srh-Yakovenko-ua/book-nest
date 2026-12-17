"use client";

import type { TagCatalogListItem } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { ContentActivity } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";

import type { TagsCatalogView, TagsEmptyVariant } from "../model/tags-list-state";
import type { TagsViewMode } from "../model/tags-query";

import { TagCard } from "./tag-card";
import { TagRow } from "./tag-row";

const CATALOG_LAYOUT = {
  grid: "grid grid-cols-1 gap-4 sm:grid-cols-2",
  list: "flex flex-col gap-2",
  skeletonCount: 6,
} as const;

type TagsCatalogProps = {
  firstTagButtonRef: Ref<HTMLButtonElement>;
  loadingAnnouncer: CollectionLoadingAnnouncer;
  onAddTag: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onDeleteTag: (tag: TagCatalogListItem) => void;
  onEditTag: (tag: TagCatalogListItem) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onShowAll: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: TagsCatalogView;
  view: TagsViewMode;
};

type TagsEmptyProps = Pick<
  TagsCatalogProps,
  "firstTagButtonRef" | "onAddTag" | "onClearAll" | "onClearSearch" | "onShowAll"
> & {
  variant: TagsEmptyVariant;
};

export function TagsCatalog({
  firstTagButtonRef,
  loadingAnnouncer,
  onAddTag,
  onClearAll,
  onClearSearch,
  onDeleteTag,
  onEditTag,
  onLoadMore,
  onRetry,
  onShowAll,
  retryButtonRef,
  state,
  view,
}: TagsCatalogProps) {
  const t = useTranslations("tags.states");

  switch (state.kind) {
    case "empty":
      return (
        <TagsEmpty
          firstTagButtonRef={firstTagButtonRef}
          onAddTag={onAddTag}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onShowAll={onShowAll}
          variant={state.variant}
        />
      );
    case "error": {
      const entry: EmptyStateEntry = {
        desc: t("error.description"),
        illu: "error-generic",
        primary: { icon: "refresh", label: t("error.retry") },
        title: t("error.title"),
      };
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={entry} />
        </div>
      );
    }
    case "list":
      return (
        <TagsList
          activity={state.activity}
          items={state.items}
          onDeleteTag={onDeleteTag}
          onEditTag={onEditTag}
          onLoadMore={onLoadMore}
          view={view}
        />
      );
    case "loading":
      return <TagsListSkeleton loadingAnnouncer={loadingAnnouncer} view={view} />;
    default:
      return assertNever(state);
  }
}

function TagCardSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Skeleton className="mt-1 size-3.5 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="size-8 shrink-0 rounded-md" />
      </div>
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-3/4" />
      <Skeleton className="mt-1 h-4 w-44" />
    </div>
  );
}

function TagRowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-card">
      <Skeleton className="size-3.5 shrink-0 rounded-full" />
      <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-4">
        <Skeleton className="h-4 w-40 md:w-60" />
        <Skeleton className="h-3.5 w-2/3 md:flex-1" />
        <Skeleton className="h-4 w-44" />
      </div>
      <Skeleton className="size-8 shrink-0 rounded-md" />
    </div>
  );
}

function TagsEmpty({
  firstTagButtonRef,
  onAddTag,
  onClearAll,
  onClearSearch,
  onShowAll,
  variant,
}: TagsEmptyProps) {
  const t = useTranslations("tags.states");
  const tContent = useTranslations("common.contentState");

  switch (variant) {
    case "all-used": {
      const entry: EmptyStateEntry = {
        desc: t("allUsed.description"),
        illu: "empty-tags",
        primary: { icon: "tag", label: t("allUsed.action") },
        title: t("allUsed.title"),
      };
      return <EmptyState onPrimary={onShowAll} state={entry} />;
    }
    case "combined": {
      const entry: EmptyStateEntry = {
        desc: t("contextualEmpty.description"),
        illu: "empty-search",
        primary: { icon: "refresh", label: tContent("clearAllCriteria") },
        title: t("contextualEmpty.title"),
      };
      return <EmptyState onPrimary={onClearAll} state={entry} />;
    }
    case "filters": {
      const entry: EmptyStateEntry = {
        desc: tContent("filters.description"),
        illu: "empty-search",
        primary: { icon: "refresh", label: tContent("resetFilters") },
        title: t("contextualEmpty.title"),
      };
      return <EmptyState onPrimary={onClearAll} state={entry} />;
    }
    case "first-use": {
      const entry: EmptyStateEntry = {
        desc: t("firstUse.description"),
        illu: "empty-tags",
        primary: { icon: "plus", label: t("firstUse.action") },
        title: t("firstUse.title"),
      };
      return <EmptyState onPrimary={onAddTag} primaryRef={firstTagButtonRef} state={entry} />;
    }
    case "neutral":
      return (
        <EmptyState
          state={{
            desc: "",
            illu: "empty-search",
            illuSize: "sm",
            title: tContent("neutral.title"),
          }}
        />
      );
    case "search": {
      const entry: EmptyStateEntry = {
        desc: tContent("search.description"),
        illu: "empty-search",
        primary: { icon: "x", label: t("contextualEmpty.clearSearch") },
        title: t("contextualEmpty.title"),
      };
      return <EmptyState onPrimary={onClearSearch} state={entry} />;
    }
    default:
      return assertNever(variant);
  }
}

function TagsList({
  activity,
  items,
  onDeleteTag,
  onEditTag,
  onLoadMore,
  view,
}: {
  activity: ContentActivity;
  items: TagCatalogListItem[];
  onDeleteTag: (tag: TagCatalogListItem) => void;
  onEditTag: (tag: TagCatalogListItem) => void;
  onLoadMore: () => void;
  view: TagsViewMode;
}) {
  const t = useTranslations("tags.catalog");

  return (
    <div className="flex flex-col gap-4">
      <RefreshingRegion isRefreshing={activity.update === "updating-criteria"}>
        <ul className={CATALOG_LAYOUT[view]}>
          {items.map((tag) => (
            <li className="flex" key={tag.id}>
              {view === "grid" ? (
                <TagCard
                  onDelete={() => onDeleteTag(tag)}
                  onEdit={() => onEditTag(tag)}
                  tag={tag}
                />
              ) : (
                <TagRow onDelete={() => onDeleteTag(tag)} onEdit={() => onEditTag(tag)} tag={tag} />
              )}
            </li>
          ))}
        </ul>
      </RefreshingRegion>

      <InfiniteScrollFooter
        autoLoad={activity.canLoadMore}
        errorLabel={t("loadMoreError")}
        onLoadMore={onLoadMore}
        retryLabel={t("retry")}
        state={activity.pagination}
      />
    </div>
  );
}

function TagsListSkeleton({
  loadingAnnouncer,
  view,
}: {
  loadingAnnouncer: CollectionLoadingAnnouncer;
  view: TagsViewMode;
}) {
  const t = useTranslations("common.collection.results");
  const announcesLoading = loadingAnnouncer === "content";

  return (
    <>
      {announcesLoading ? (
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      ) : null}
      <div aria-busy className={CATALOG_LAYOUT[view]}>
        {Array.from({ length: CATALOG_LAYOUT.skeletonCount }, (_, index) =>
          view === "grid" ? <TagCardSkeleton key={index} /> : <TagRowSkeleton key={index} />,
        )}
      </div>
    </>
  );
}
