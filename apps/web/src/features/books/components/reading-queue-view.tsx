"use client";

import type { BookView, Nullable, ReadingQueueItemView } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { EmptyReason } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { SummaryError } from "@/components/summary-error";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGenres } from "@/features/genres";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useWriteFailureToast } from "@/hooks/use-write-failure-toast";
import { useRouter } from "@/i18n/navigation";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { withPresenceRetry } from "@/lib/collection-presence";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LibraryPresence } from "../api/use-library-presence";
import type { QueueReadingIntent } from "../model/book-reading-action";
import type { LibraryBookLabels } from "../model/library-book";

import { useBookFacets } from "../api/use-book-facets";
import { useLibraryPresence } from "../api/use-library-presence";
import {
  useReadingQueue,
  useReadingQueueSummary,
  useReorderReadingQueue,
} from "../api/use-reading-queue";
import { useSeriesOrderIssues } from "../api/use-series-order-check";
import { useSelectedTagsLookup } from "../api/use-tags-search";
import { useQueueSummaryCards } from "../hooks/use-queue-summary-cards";
import { BOOK_CREATE_PATH } from "../model/book-create-href";
import { toQueuePickerItems } from "../model/queue-placement";
import {
  type QueueFilterState,
  toQueueFilterPatch,
  toQueueFilterState,
} from "../model/reading-queue-filters";
import { SERIES_ORDER_SIDEBAR_LIMIT } from "../model/series-order-check";
import { useReadingQueueFilterChips } from "../model/use-reading-queue-filter-chips";
import { useReadingQueueQuery } from "../model/use-reading-queue-query";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { AddBookToQueueDialog } from "./add-book-to-queue-dialog";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";
import { QueueSummaryCards, QueueSummaryCardsSkeleton } from "./queue-summary-cards";
import { QueueVolumeBlock, QueueVolumeSkeleton } from "./queue-volume-block";
import { ReadingQueueFilters } from "./reading-queue-filters";
import { ReadingQueueList } from "./reading-queue-list";
import { ReadingQueueOverviewPanel } from "./reading-queue-overview-panel";
import { ReadingQueueToolbar } from "./reading-queue-toolbar";
import { SeriesOrderCheckBlock } from "./series-order-check-block";
import { SeriesOrderCheckSkeleton } from "./series-order-check-skeleton";
import { StartReadingDialog } from "./start-reading-dialog";
import { UpdateReadingProgressDialog } from "./update-reading-progress-dialog";

const SKELETON_COUNT = 6;

const QUEUE_EMPTY_HREF = {
  addFirstBook: BOOK_CREATE_PATH,
  openLibrary: "/books",
} as const;

type QueueReadingTarget = {
  book: BookView;
  intent: QueueReadingIntent;
};

export function ReadingQueueView() {
  const t = useTranslations("readingQueue");
  const tLibrary = useTranslations("books.library");
  const tFormat = useTranslations("books.format.options");
  const tStatus = useTranslations("books.readingStatus.options");
  const tOwnership = useTranslations("books.ownershipStatus.options");
  const tAgeCategory = useTranslations("books.classification.ageCategoryLabels");

  const queue = useReadingQueueQuery();
  const queueQuery = useReadingQueue(queue.listParams);
  const { data, refetch } = queueQuery;
  const summary = useReadingQueueSummary();
  const presence = useLibraryPresence();
  const seriesOrderIssues = useSeriesOrderIssues({ limit: SERIES_ORDER_SIDEBAR_LIMIT });
  const genres = useGenres();
  const bookFacets = useBookFacets("queue");
  const selectedTags = useSelectedTagsLookup(queue.state.tag);
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const reorder = useReorderReadingQueue(queue.listParams);

  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [readingTarget, setReadingTarget] = useState<Nullable<QueueReadingTarget>>(null);
  const [readingOpen, setReadingOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const serverItems = data?.items ?? [];
  const unfilteredQueueTotal = data?.totalCount;
  const isQueueEmpty = unfilteredQueueTotal === 0;
  const listState = resolveContentState({
    base: countEvidence(unfilteredQueueTotal),
    criteria: { hasFilters: queue.hasActiveFilters, hasSearch: queue.hasActiveSearch },
    loadedCount: data === undefined ? undefined : data.items.length,
    request: toContentRequest(queueQuery),
  });
  const listFailed = listState.base.kind === "error";
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: summary.isLoadingError });
  const isUpdatingCriteria = listState.activity.update === "updating-criteria";
  const showHeaderAddBook = !isQueueEmpty || presence.kind !== "ready";
  const queueChrome = collectionChrome({
    baseTotal: unfilteredQueueTotal,
    hasQuery: queue.isFiltered,
    initialError: listFailed,
  });

  const reportWriteFailure = useWriteFailureToast();
  const serverOrderKey = serverItems.map((item) => item.book.id).join("\n");
  const [localOrder, setLocalOrder] = useState<string[]>(() =>
    serverItems.map((item) => item.book.id),
  );
  const [syncedKey, setSyncedKey] = useState(serverOrderKey);
  if (serverOrderKey !== syncedKey) {
    setSyncedKey(serverOrderKey);
    setLocalOrder(serverItems.map((item) => item.book.id));
  }

  const serverItemById = new Map(serverItems.map((item) => [item.book.id, item]));
  const localItems = localOrder
    .map((id) => serverItemById.get(id))
    .filter((item): item is ReadingQueueItemView => item !== undefined);

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const authorNameById = new Map(
    (bookFacets.data?.authors ?? []).map((author) => [author.id, author.name]),
  );

  function rememberEntity(id: string, name: string) {
    setEntityLabels((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
  }

  function resolveEntityName(id: string): string | undefined {
    return entityLabels[id] ?? selectedTags.tags.get(id)?.name;
  }

  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();
  const previousServerOrderKey = useRef(serverOrderKey);
  useEffect(() => {
    const previousKey = previousServerOrderKey.current;
    previousServerOrderKey.current = serverOrderKey;
    const previousIds = previousKey === "" ? [] : previousKey.split("\n");
    const currentIds = serverOrderKey === "" ? [] : serverOrderKey.split("\n");
    const removedVisibleBook = previousIds.some((id) => !currentIds.includes(id));
    const focusLeftToBody =
      document.activeElement === null || document.activeElement === document.body;
    if (!removedVisibleBook || !focusLeftToBody) return;
    listHeadingRef.current?.focus({ preventScroll: true });
  }, [serverOrderKey]);

  const labels: LibraryBookLabels = {
    ageBadge18Plus: tAgeCategory("18_plus"),
    borrowedFrom: (name) => tLibrary("card.borrowedFrom", { name }),
    formatLabel: (value) => tFormat(value),
    genreName: (key) => genreNameByKey.get(key) ?? key,
    lentTo: (name) => tLibrary("card.lentTo", { name }),
    ownershipLabel: (value) => tOwnership(value),
    pagesText: (value) => tLibrary("meta.pages", { value }),
    progressAriaLabel: (current, total) => tLibrary("progress.ariaLabel", { current, total }),
    progressUnit: tLibrary("progress.unit"),
    ratingLabel: (value) => tLibrary("rating.ariaLabel", { value }),
    seriesPosition: (position, total) => tLibrary("card.seriesPosition", { position, total }),
    statusLabel: (value) => tStatus(value),
  };

  const seriesWithIssuesCount = seriesOrderIssues.data?.seriesInQueueWithIssuesCount ?? 0;
  const summaryCards = useQueueSummaryCards({
    seriesWithIssuesCount,
    summary: summary.data ?? null,
  });

  const filterCount = queue.activeFilterCount;
  const displayItems = localItems;
  const isFiltered = queue.isFiltered;
  const canReorder = !isFiltered && !reorder.isPending && !isUpdatingCriteria;
  const filters: QueueFilterState = toQueueFilterState(queue.state);
  const filterChips = useReadingQueueFilterChips({
    filters,
    labelSources: {
      authorName: (id) => authorNameById.get(id),
      genreName: (key) => genreNameByKey.get(key),
      pending: {
        authors: bookFacets.isPending,
        genres: genres.isPending,
        tags: selectedTags.isPending,
      },
      resolveEntityName,
      resolveTag: (id) => selectedTags.tags.get(id),
    },
    setState: queue.setState,
  });
  const resultCounts: CollectionResultCounts =
    data === undefined
      ? {}
      : { baseTotal: data.totalCount, filteredTotal: data.count, loadedCount: data.items.length };

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    queue.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    queue.clearSearch();
    searchInputRef.current?.focus();
  }

  function commitOrder(items: ReadingQueueItemView[]) {
    reorder.mutate(
      items.map((item) => item.book.id),
      {
        onError: (error) => {
          if (isApiErrorStatus(error, HTTP_STATUS.locked)) {
            setLocalOrder(serverItems.map((item) => item.book.id));
          }
          reportWriteFailure({ error, rejected: t("reorder.error") });
        },
      },
    );
  }

  function handleMove(items: ReadingQueueItemView[]) {
    if (!canReorder) return;
    setLocalOrder(items.map((item) => item.book.id));
    commitOrder(items);
  }

  function commitDraggedOrder() {
    if (!canReorder) return;
    commitOrder(localItems);
  }

  function reorderLocally(items: ReadingQueueItemView[]) {
    if (!canReorder) return;
    setLocalOrder(items.map((item) => item.book.id));
  }

  function retryQueue() {
    if (summaryOwner === "collection") {
      retryFailedQueries([queueQuery, summary]);
      return;
    }
    void refetch();
  }

  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  const dragHint = isQueueEmpty || listFailed ? "hidden" : isFiltered ? "filtered" : "available";
  const toolbar = (
    <ReadingQueueToolbar
      dragHint={dragHint}
      filterChips={filterChips}
      filters={
        <ReadingQueueFilters
          activeCount={filterCount}
          onApply={(next) => void queue.setState(toQueueFilterPatch(next))}
          onRememberEntity={rememberEntity}
          resolveEntityName={resolveEntityName}
          state={filters}
        />
      }
      onClearAll={clearAll}
      onClearSearch={queue.clearSearch}
      onSearch={queue.setSearch}
      results={{
        counts: resultCounts,
        hasCriteria: isFiltered,
        status: contentResultsStatus(listState),
      }}
      search={queue.state.q}
      searchInputRef={searchInputRef}
      searchResetKey={searchResetKey}
    />
  );

  const summaryRegion =
    summaryOwner === "collection" ? null : (
      <>
        <RefetchErrorBanner
          className="py-1.5"
          state={
            summary.isRefetchError
              ? { isRetrying: summary.isRefetching, onRetry: () => void summary.refetch() }
              : null
          }
        />
        <SummaryError
          state={summaryOwner === "summary" ? { onRetry: () => void summary.refetch() } : null}
        >
          <QueueSummaryCards
            isLoading={summary.isPending}
            mobileAction={
              data === undefined ? undefined : (
                <ReadingQueueOverviewPanel
                  isLoading={summary.isPending}
                  items={serverItems}
                  seriesWithIssuesCount={seriesWithIssuesCount}
                  summaryCards={summaryCards}
                />
              )
            }
            seriesWithIssuesCount={seriesWithIssuesCount}
            summary={summary.data ?? null}
          />
        </SummaryError>
      </>
    );

  function renderCollection(results: ReactNode) {
    return (
      <>
        {summaryRegion}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            <h2 className="sr-only" ref={listHeadingRef} tabIndex={-1}>
              {t("listHeading")}
            </h2>
            <QueueVolumeBlock className="max-sm:hidden lg:hidden" items={serverItems} />
            {toolbar}
            {results}
          </div>

          <aside className="hidden flex-col gap-4 lg:flex">
            <QueueVolumeBlock items={serverItems} />
            <SeriesOrderCheckBlock />
          </aside>
        </div>
      </>
    );
  }

  function renderQueueBody(): ReactNode {
    switch (listState.base.kind) {
      case "empty":
        if (listState.base.reason === "initial") {
          return (
            <>
              {queueChrome.showTools ? toolbar : null}
              <QueueEmptyCollection
                onOpenPicker={() => setAddOpen(true)}
                openPickerButtonRef={createButtonRef}
                presence={withPresenceRetry({ presence, wrapRetry: withRetryFocus })}
                retryButtonRef={retryButtonRef}
              />
            </>
          );
        }
        return renderCollection(
          <QueueNoResults
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            reason={listState.base.reason}
          />,
        );
      case "error":
      case "restricted":
      case "unavailable":
        return (
          <>
            {summaryRegion}
            {queueChrome.showTools ? toolbar : null}
            <div aria-live="assertive" role="alert">
              <EmptyState
                onPrimary={withRetryFocus(retryQueue)}
                primaryRef={retryButtonRef}
                state={errorState}
              />
            </div>
          </>
        );
      case "loading":
        if (listState.base.reason === "initial") return <QueueSkeleton />;
        return renderCollection(<QueueListSkeleton />);
      case "ready":
        return renderCollection(
          <RefreshingRegion isRefreshing={isUpdatingCriteria}>
            <ReadingQueueList
              canMove={canReorder}
              draggable={canReorder}
              filtered={isFiltered}
              items={displayItems}
              labels={labels}
              onDragCommit={commitDraggedOrder}
              onMove={handleMove}
              onReadingAction={(item, intent) => {
                setReadingTarget({ book: item.book, intent });
                setReadingOpen(true);
              }}
              onRemove={(item) => removeFromQueue.request({ book: item.book })}
              onReorderLocal={reorderLocally}
            />
          </RefreshingRegion>,
        );
      default:
        return assertNever(listState.base);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {showHeaderAddBook ? (
          <Button
            className="self-start sm:self-auto"
            onClick={() => setAddOpen(true)}
            ref={createButtonRef}
          >
            <UiIcon name="plus" size={16} />
            {t("addBook")}
          </Button>
        ) : null}
      </header>

      <RefetchErrorBanner
        state={
          listState.activity.refetchFailed
            ? {
                isRetrying: listState.activity.update === "refreshing",
                onRetry: () => void refetch(),
              }
            : null
        }
      />

      <section
        aria-label={t("title")}
        className={cn("flex flex-col gap-6", RETRY_FOCUS_RING.onTarget)}
        ref={resultsRegionRef}
        tabIndex={-1}
      >
        {renderQueueBody()}
      </section>

      <AddBookToQueueDialog
        onCloseAutoFocus={focusCreateButtonOnClose}
        onOpenChange={setAddOpen}
        open={addOpen}
        queueItems={toQueuePickerItems(serverItems)}
      />
      <StartReadingDialog
        book={readingOpen && readingTarget?.intent === "start" ? readingTarget.book : null}
        onOpenChange={setReadingOpen}
      />
      {readingTarget?.intent === "resume" ? (
        <ChangeReadingStatusDialog
          book={readingTarget.book}
          intent="resume"
          onOpenChange={setReadingOpen}
          open={readingOpen}
        />
      ) : null}
      {readingTarget?.intent === "progress" ? (
        <UpdateReadingProgressDialog
          book={readingTarget.book}
          onOpenChange={setReadingOpen}
          open={readingOpen}
        />
      ) : null}
      <QueueRemovalConfirmDialog {...removeFromQueue.confirmDialog} />
    </div>
  );
}

function QueueEmptyCollection({
  onOpenPicker,
  openPickerButtonRef,
  presence,
  retryButtonRef,
}: {
  onOpenPicker: () => void;
  openPickerButtonRef: Ref<HTMLButtonElement>;
  presence: LibraryPresence;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("readingQueue");
  const tBooks = useTranslations("books");
  const router = useRouter();

  switch (presence.kind) {
    case "error": {
      const errorState: EmptyStateEntry = {
        desc: t("error.description"),
        illu: "error-generic",
        primary: { icon: "refresh", label: t("error.retry") },
        title: t("error.title"),
      };
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState onPrimary={presence.retry} primaryRef={retryButtonRef} state={errorState} />
        </div>
      );
    }
    case "pending":
      return <QueueListSkeleton />;
    case "ready": {
      if (presence.total === 0) {
        const noBooksState: EmptyStateEntry = {
          desc: t("empty.noBooks.description"),
          illu: "empty-queue",
          primary: { icon: "plus", label: tBooks("firstBook.cta") },
          title: t("empty.noBooks.title"),
        };
        return (
          <EmptyState
            onPrimary={() => router.push(QUEUE_EMPTY_HREF.addFirstBook)}
            state={noBooksState}
          />
        );
      }
      const emptyQueueState: EmptyStateEntry = {
        desc: t("empty.description"),
        illu: "empty-queue",
        primary: { icon: "plus", label: t("empty.cta") },
        secondary: { icon: "book", label: t("empty.secondary") },
        title: t("empty.title"),
      };
      return (
        <EmptyState
          onPrimary={onOpenPicker}
          onSecondary={() => router.push(QUEUE_EMPTY_HREF.openLibrary)}
          primaryRef={openPickerButtonRef}
          state={emptyQueueState}
        />
      );
    }
    default:
      return assertNever(presence);
  }
}

function QueueListSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-2.5">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <Skeleton className="h-[9.5rem] w-full rounded-xl" key={index} />
      ))}
    </div>
  );
}

function QueueNoResults({
  onClearAll,
  onClearSearch,
  reason,
}: {
  onClearAll: () => void;
  onClearSearch: () => void;
  reason: Exclude<EmptyReason, "initial">;
}) {
  const t = useTranslations("readingQueue");
  const tContent = useTranslations("common.contentState");
  const tSearch = useTranslations("common.collection.search");

  switch (reason) {
    case "combined":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: t("noSearchResults.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("clearAllCriteria") },
            title: t("noSearchResults.title"),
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
            desc: tContent("filters.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("resetFilters") },
            title: tContent("filters.title"),
          }}
        />
      );
    case "search":
      return (
        <EmptyState
          onPrimary={onClearSearch}
          state={{
            desc: tContent("search.description"),
            illu: "empty-search",
            illuSize: "sm",
            primary: { icon: "x", label: tSearch("clear") },
            title: tContent("search.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}

function QueueSkeleton() {
  return (
    <>
      <QueueSummaryCardsSkeleton />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <QueueVolumeSkeleton className="max-sm:hidden lg:hidden" />
          <CollectionToolbarSkeleton filters results search variant="full" />
          <QueueListSkeleton />
        </div>
        <div className="hidden flex-col gap-4 lg:flex">
          <QueueVolumeSkeleton />
          <SeriesOrderCheckSkeleton />
        </div>
      </div>
    </>
  );
}
