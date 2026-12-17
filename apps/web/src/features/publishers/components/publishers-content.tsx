"use client";

import type { LibraryPublisherListItem, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { type Ref, type RefObject, useEffect, useRef } from "react";

import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { ContentActivity, EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { PublishersEmptyEntry } from "../model/publisher-archive-state";
import type { PublishersViewMode } from "../model/publisher-query";

import { PublisherCard } from "./publisher-card";
import { PublisherRow } from "./publisher-row";
import { PublishersSkeleton } from "./publishers-skeleton";

const GRID_COLUMNS = {
  withoutSidebar: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
  withSidebar: "grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3",
} as const;

type PublishersContentProps = {
  emptyEntry: PublishersEmptyEntry;
  hasSidebar: boolean;
  loadingAnnouncer: CollectionLoadingAnnouncer;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onOpenBooksWithoutPublisher: () => void;
  onRetry: () => void;
  onRetrySummary: () => void;
  publishers: LibraryPublisherListItem[];
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
  view: PublishersViewMode;
};

type PublishersEmptyProps = Pick<
  PublishersContentProps,
  | "emptyEntry"
  | "onAddBook"
  | "onClearAll"
  | "onClearSearch"
  | "onOpenBooksWithoutPublisher"
  | "onRetrySummary"
  | "retryButtonRef"
> & {
  gridColumns: string;
  reason: EmptyReason;
  view: PublishersViewMode;
};

export function PublishersContent({
  emptyEntry,
  hasSidebar,
  loadingAnnouncer,
  onAddBook,
  onClearAll,
  onClearSearch,
  onLoadMore,
  onOpenBooksWithoutPublisher,
  onRetry,
  onRetrySummary,
  publishers,
  retryButtonRef,
  state,
  view,
}: PublishersContentProps) {
  const gridColumns = hasSidebar ? GRID_COLUMNS.withSidebar : GRID_COLUMNS.withoutSidebar;
  const { activity, base } = state;

  switch (base.kind) {
    case "empty":
      return (
        <PublishersEmpty
          emptyEntry={emptyEntry}
          gridColumns={gridColumns}
          onAddBook={onAddBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onOpenBooksWithoutPublisher={onOpenBooksWithoutPublisher}
          onRetrySummary={onRetrySummary}
          reason={base.reason}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <PublishersError onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return (
        <PublishersSkeleton
          gridColumns={gridColumns}
          loadingAnnouncer={loadingAnnouncer}
          view={view}
        />
      );
    case "ready":
      return (
        <PublishersResultsSection
          activity={activity}
          gridColumns={gridColumns}
          onLoadMore={onLoadMore}
          publishers={publishers}
          view={view}
        />
      );
    default:
      return assertNever(base);
  }
}

function focusWasLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}

function PublishersEmpty({
  emptyEntry,
  gridColumns,
  onAddBook,
  onClearAll,
  onClearSearch,
  onOpenBooksWithoutPublisher,
  onRetrySummary,
  reason,
  retryButtonRef,
  view,
}: PublishersEmptyProps) {
  const t = useTranslations("publishers.states");
  const tContent = useTranslations("common.contentState");

  switch (reason) {
    case "combined":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: tContent("combined.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("clearAllCriteria") },
            title: t("noFilteredResults.title"),
          }}
        />
      );
    case "contextual":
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
    case "filters":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: t("noFilteredResults.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("resetFilters") },
            title: t("noFilteredResults.title"),
          }}
        />
      );
    case "initial":
      return (
        <PublishersFirstUse
          emptyEntry={emptyEntry}
          gridColumns={gridColumns}
          onAddBook={onAddBook}
          onOpenBooksWithoutPublisher={onOpenBooksWithoutPublisher}
          onRetrySummary={onRetrySummary}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "search":
      return (
        <EmptyState
          onPrimary={onClearSearch}
          state={{
            desc: t("noSearchResults.description"),
            illu: "empty-search",
            primary: { icon: "x", label: t("noSearchResults.clear") },
            title: t("noSearchResults.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}

function PublishersError({
  onRetry,
  retryButtonRef,
}: {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("publishers.states");

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState
        onPrimary={onRetry}
        primaryRef={retryButtonRef}
        state={{
          desc: t("error.description"),
          illu: "error-generic",
          primary: { icon: "refresh", label: t("error.retry") },
          title: t("error.title"),
        }}
      />
    </div>
  );
}

function PublishersFirstUse({
  emptyEntry,
  gridColumns,
  onAddBook,
  onOpenBooksWithoutPublisher,
  onRetrySummary,
  retryButtonRef,
  view,
}: Omit<PublishersEmptyProps, "onClearAll" | "onClearSearch" | "reason">) {
  const t = useTranslations("publishers.states");
  const tBooks = useTranslations("books");

  switch (emptyEntry) {
    case "addBook":
      return (
        <EmptyState
          onPrimary={onAddBook}
          state={{
            desc: t("empty.description"),
            illu: "empty-publishers",
            primary: { icon: "plus", label: t("empty.addBook") },
            title: t("empty.title"),
          }}
        />
      );
    case "addFirstBook":
      return (
        <EmptyState
          onPrimary={onAddBook}
          state={{
            desc: t("empty.noBooksDescription"),
            illu: "empty-publishers",
            primary: { icon: "plus", label: tBooks("firstBook.cta") },
            title: t("empty.title"),
          }}
        />
      );
    case "error":
      return <PublishersError onRetry={onRetrySummary} retryButtonRef={retryButtonRef} />;
    case "fillMissingPublishers":
      return (
        <EmptyState
          onPrimary={onOpenBooksWithoutPublisher}
          state={{
            desc: t("empty.missingPublisherDescription"),
            illu: "empty-publishers",
            primary: { icon: "book", label: t("empty.openBooksWithoutPublisher") },
            title: t("empty.title"),
          }}
        />
      );
    case "pending":
      return (
        <PublishersSkeleton gridColumns={gridColumns} loadingAnnouncer="content" view={view} />
      );
    default:
      return assertNever(emptyEntry);
  }
}

function PublishersResults({
  gridColumns,
  listRef,
  publishers,
  view,
}: {
  gridColumns: string;
  listRef: RefObject<Nullable<HTMLUListElement>>;
  publishers: LibraryPublisherListItem[];
  view: PublishersViewMode;
}) {
  const tPage = useTranslations("publishers.page");

  if (view === "list") {
    return (
      <ul aria-label={tPage("resultsTitle")} className="flex flex-col gap-3" ref={listRef}>
        {publishers.map((publisher) => (
          <li className="flex" key={publisher.id}>
            <PublisherRow publisher={publisher} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul aria-label={tPage("resultsTitle")} className={cn("grid gap-5", gridColumns)} ref={listRef}>
      {publishers.map((publisher) => (
        <li className="flex" key={publisher.id}>
          <PublisherCard publisher={publisher} />
        </li>
      ))}
    </ul>
  );
}

function PublishersResultsSection({
  activity,
  gridColumns,
  onLoadMore,
  publishers,
  view,
}: {
  activity: ContentActivity;
  gridColumns: string;
  onLoadMore: () => void;
  publishers: LibraryPublisherListItem[];
  view: PublishersViewMode;
}) {
  const t = useTranslations("publishers.results");
  const listRef = useRef<HTMLUListElement>(null);
  const firstAppendedIndexRef = useRef<Nullable<number>>(null);
  const isFetchingNextPage = activity.pagination === "loading";

  useEffect(() => {
    const firstAppendedIndex = firstAppendedIndexRef.current;
    if (firstAppendedIndex === null || isFetchingNextPage) return;
    if (!focusWasLost()) {
      firstAppendedIndexRef.current = null;
      return;
    }
    const target = listRef.current?.children.item(firstAppendedIndex)?.querySelector("a");
    if (target === null || target === undefined) return;
    firstAppendedIndexRef.current = null;
    target.focus();
  }, [activity.pagination, isFetchingNextPage, publishers.length]);

  const requestNextPage = () => {
    if (!activity.canLoadMore) return;
    firstAppendedIndexRef.current = publishers.length;
    onLoadMore();
  };

  return (
    <div className="flex flex-col gap-6">
      <RefreshingRegion isRefreshing={activity.update === "updating-criteria"}>
        <PublishersResults
          gridColumns={gridColumns}
          listRef={listRef}
          publishers={publishers}
          view={view}
        />
      </RefreshingRegion>
      <InfiniteScrollFooter
        autoLoad={activity.canLoadMore}
        errorLabel={t("loadMoreError")}
        onLoadMore={requestNextPage}
        retryLabel={t("loadMoreRetry")}
        state={activity.pagination}
      />
    </div>
  );
}
