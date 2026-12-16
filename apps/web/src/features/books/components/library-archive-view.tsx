"use client";

import type { MediaView, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { BookCard } from "@/components/ui/book-card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { withPresenceRetry } from "@/lib/collection-presence";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LibraryPresence } from "../api/use-library-presence";
import type { LibraryActions, PendingBookAction } from "../model/book-card-actions";
import type { LibraryBook, LibraryBookLinkComponent } from "../model/library-book";
import type { LibraryInvalidRange } from "../model/use-library-query";

import { useLibrarySelectionStore } from "../model/selection-store";
import { BookActionDialogs } from "./book-action-dialogs";
import { BookCardActions } from "./book-card-actions";
import { BookRow } from "./book-row";
import { LibraryArchiveToolbar, type LibraryToolbarControls } from "./library-archive-toolbar";
import { LibraryBulkBar } from "./library-bulk-bar";
import { LibraryCoverViewer } from "./library-cover-viewer";
import { LibraryInvalidRangeState } from "./library-invalid-range-state";

export type LibraryArchiveViewProps = LibraryToolbarControls & {
  actions: LibraryActions;
  allShownLabel: string;
  books: LibraryBook[];
  coverViewLabel: string;
  emptyState: EmptyStateEntry;
  emptyStatePrecondition?: LibraryPresence;
  errorState: EmptyStateEntry;
  filteredTotal?: number;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasNextPage: boolean;
  header?: ReactNode;
  invalidRange: Nullable<LibraryInvalidRange>;
  isError: boolean;
  isFetchingNextPage: boolean;
  isLoadMoreError: boolean;
  isPending: boolean;
  isRefreshing: boolean;
  libraryTotal: number;
  libraryTotalLoading: boolean;
  linkComponent?: LibraryBookLinkComponent;
  loadMoreErrorLabel: string;
  onAddBook?: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onEmptySecondary?: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  refetchError: Nullable<RefetchErrorState>;
  showPublisher?: boolean;
  sidebar?: ReactNode;
};

type ActiveCover = {
  bookId: string;
  media: MediaView;
  title: string;
};

type CardRenderProps = {
  renderActions: (book: LibraryBook, compact?: boolean) => ReactNode;
  selectBookLabel: (title: string) => string;
};

const SKELETON_COUNT = 8;
const STAGGER_STEP_MS = 45;
const STAGGER_MAX_MS = 360;
const GRID_CLASS = "grid grid-cols-2 gap-5 max-sm:gap-3 xl:grid-cols-3";

export function LibraryArchiveView(props: LibraryArchiveViewProps) {
  const {
    actions,
    books,
    emptyStatePrecondition,
    hasActiveFilters,
    hasActiveSearch,
    header,
    invalidRange,
    isError,
    isPending,
    onClearAll,
    onClearSearch,
    onRetry,
    refetchError,
    sidebar,
  } = props;

  const t = useTranslations("books.library");
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);
  const [pending, setPending] = useState<null | PendingBookAction>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const clearSelection = useLibrarySelectionStore((state) => state.clear);
  const selectionMode = useLibrarySelectionStore((state) => state.selectionMode);
  const exitSelection = useLibrarySelectionStore((state) => state.exitSelection);

  const visibleBookIdsKey = books.map((book) => book.id).join("\n");

  useEffect(() => {
    const ids = visibleBookIdsKey === "" ? [] : visibleBookIdsKey.split("\n");
    useLibrarySelectionStore.getState().setAvailable(ids);
  }, [visibleBookIdsKey]);

  useEffect(() => () => useLibrarySelectionStore.getState().exitSelection(), []);

  useEffect(() => {
    if (!selectionMode) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") exitSelection();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectionMode, exitSelection]);

  const renderActions = (book: LibraryBook, compact?: boolean) => (
    <BookCardActions actions={actions} book={book} compact={compact} onOpenDialog={setPending} />
  );
  const selectBookLabel = (title: string) => t("bulk.selectBook", { title });
  const invalidRangeFocusingResults =
    invalidRange === null
      ? null
      : {
          ...invalidRange,
          onClear: () => {
            invalidRange.onClear();
            resultsHeadingRef.current?.focus();
          },
        };

  const emptyStatePreconditionRetryingFocus =
    emptyStatePrecondition === undefined
      ? undefined
      : withPresenceRetry({ presence: emptyStatePrecondition, wrapRetry: withRetryFocus });

  const isTrueEmpty =
    !isPending && !isError && books.length === 0 && !hasActiveSearch && !hasActiveFilters;

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    onClearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    onClearSearch();
    searchInputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      {header}

      {isTrueEmpty ? null : (
        <LibraryArchiveToolbar
          {...props}
          onClearAll={clearAll}
          resultCounts={invalidRange === null ? libraryResultCounts(props) : null}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      )}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("resultsTitle")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <LibraryContent
            {...props}
            emptyStatePrecondition={emptyStatePreconditionRetryingFocus}
            invalidRange={invalidRangeFocusingResults}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onRetry={withRetryFocus(onRetry)}
            renderActions={renderActions}
            retryButtonRef={retryButtonRef}
            selectBookLabel={selectBookLabel}
          />
        </div>
        {isTrueEmpty ? null : sidebar}
      </div>

      <LibrarySelectionBar actions={actions} books={books} onOpenDialog={setPending} />

      <BookActionDialogs
        actions={actions}
        onClearSelection={clearSelection}
        onClose={() => setPending(null)}
        pending={pending}
      />
    </div>
  );
}

function BookCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <Skeleton className="aspect-[3/4] w-full rounded-none" />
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

function BooksGrid({
  books,
  coverViewLabel,
  linkComponent,
  onActivateCover,
  renderActions,
  selectBookLabel,
  showPublisher,
}: CardRenderProps & {
  books: LibraryBook[];
  coverViewLabel: string;
  linkComponent?: LibraryBookLinkComponent;
  onActivateCover: (cover: ActiveCover) => void;
  showPublisher: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={GRID_CLASS}>
      {books.map((book, index) => (
        <LibraryGridCard
          book={book}
          coverViewLabel={coverViewLabel}
          index={index}
          key={book.id}
          linkComponent={linkComponent}
          onActivateCover={onActivateCover}
          prefersReducedMotion={prefersReducedMotion}
          renderActions={renderActions}
          selectBookLabel={selectBookLabel}
          showPublisher={showPublisher}
        />
      ))}
    </div>
  );
}

function BooksGridSkeleton() {
  return (
    <div aria-busy className={GRID_CLASS}>
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          className="grid motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in"
          key={index}
          style={{ animationDelay: staggerDelay(index) }}
        >
          <BookCardSkeleton />
        </div>
      ))}
    </div>
  );
}

function LibraryContent({
  allShownLabel,
  books,
  coverViewLabel,
  emptyState,
  emptyStatePrecondition,
  errorState,
  hasActiveFilters,
  hasActiveSearch,
  hasNextPage,
  invalidRange,
  isError,
  isFetchingNextPage,
  isLoadMoreError,
  isPending,
  isRefreshing,
  libraryTotal,
  libraryTotalLoading,
  linkComponent,
  loadMoreErrorLabel,
  onAddBook,
  onClearAll,
  onClearSearch,
  onEmptySecondary,
  onLoadMore,
  onRetry,
  renderActions,
  retryButtonRef,
  selectBookLabel,
  showPublisher = true,
  view,
}: CardRenderProps & LibraryArchiveViewProps & { retryButtonRef: Ref<HTMLButtonElement> }) {
  const [activeCover, setActiveCover] = useState<ActiveCover | null>(null);

  if (invalidRange) {
    return <LibraryInvalidRangeState {...invalidRange} />;
  }

  if (isError) {
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState
          onPrimary={onRetry}
          onSecondary={onAddBook}
          primaryRef={retryButtonRef}
          state={errorState}
        />
      </div>
    );
  }

  if (isPending) {
    return <BooksGridSkeleton />;
  }

  if (books.length === 0) {
    if (!libraryTotalLoading && libraryTotal === 0) {
      return (
        <LibraryEmptyCollection
          emptyState={emptyState}
          errorState={errorState}
          onAddBook={onAddBook}
          onEmptySecondary={onEmptySecondary}
          precondition={emptyStatePrecondition}
          retryButtonRef={retryButtonRef}
        />
      );
    }
    if (hasActiveSearch || hasActiveFilters) {
      return (
        <RefreshingRegion isRefreshing={isRefreshing}>
          <LibraryNoResults
            hasActiveFilters={hasActiveFilters}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
          />
        </RefreshingRegion>
      );
    }
    return (
      <LibraryEmptyCollection
        emptyState={emptyState}
        errorState={errorState}
        onAddBook={onAddBook}
        onEmptySecondary={onEmptySecondary}
        precondition={emptyStatePrecondition}
        retryButtonRef={retryButtonRef}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <RefreshingRegion isRefreshing={isRefreshing}>
        {view === "list" ? (
          <div className="flex flex-col gap-2.5">
            {books.map((book) => (
              <LibraryListRow
                book={book}
                key={book.id}
                linkComponent={linkComponent}
                renderActions={renderActions}
                selectBookLabel={selectBookLabel}
                showPublisher={showPublisher}
              />
            ))}
          </div>
        ) : (
          <BooksGrid
            books={books}
            coverViewLabel={coverViewLabel}
            linkComponent={linkComponent}
            onActivateCover={setActiveCover}
            renderActions={renderActions}
            selectBookLabel={selectBookLabel}
            showPublisher={showPublisher}
          />
        )}
      </RefreshingRegion>

      <div className="flex flex-col items-center gap-2 pt-2">
        <InfiniteScrollFooter
          allShownLabel={allShownLabel}
          errorLabel={loadMoreErrorLabel}
          onLoadMore={onLoadMore}
          state={infiniteScrollStateOf({
            hasNextPage,
            isFetchingNextPage,
            isFetchNextPageError: isLoadMoreError,
          })}
        />
      </div>

      {activeCover && (
        <LibraryCoverViewer
          bookId={activeCover.bookId}
          key={activeCover.bookId}
          media={activeCover.media}
          onClose={() => setActiveCover(null)}
          title={activeCover.title}
        />
      )}
    </div>
  );
}

function LibraryEmptyCollection({
  emptyState,
  errorState,
  onAddBook,
  onEmptySecondary,
  precondition,
  retryButtonRef,
}: Pick<LibraryArchiveViewProps, "emptyState" | "errorState" | "onAddBook" | "onEmptySecondary"> & {
  precondition?: LibraryPresence;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  if (precondition?.kind === "pending") return <BooksGridSkeleton />;

  if (precondition?.kind === "error") {
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState onPrimary={precondition.retry} primaryRef={retryButtonRef} state={errorState} />
      </div>
    );
  }

  return <EmptyState onPrimary={onAddBook} onSecondary={onEmptySecondary} state={emptyState} />;
}

function LibraryGridCard({
  book,
  coverViewLabel,
  index,
  linkComponent,
  onActivateCover,
  prefersReducedMotion,
  renderActions,
  selectBookLabel,
  showPublisher,
}: CardRenderProps & {
  book: LibraryBook;
  coverViewLabel: string;
  index: number;
  linkComponent?: LibraryBookLinkComponent;
  onActivateCover: (cover: ActiveCover) => void;
  prefersReducedMotion: boolean | null;
  showPublisher: boolean;
}) {
  const selected = useLibrarySelectionStore((state) => state.selectedIds.has(book.id));
  const selectionMode = useLibrarySelectionStore((state) => state.selectionMode);
  const toggle = useLibrarySelectionStore((state) => state.toggle);
  const coverMedia = book.coverMedia;

  return (
    <div
      className="relative grid motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      style={{ animationDelay: staggerDelay(index) }}
    >
      {selectionMode ? (
        <div className="absolute -top-2.5 -left-2.5 z-30">
          <SelectionCheckbox
            checked={selected}
            label={selectBookLabel(book.title)}
            onToggle={() => toggle(book.id)}
          />
        </div>
      ) : null}
      <motion.div
        className="grid h-full"
        transition={{ duration: 0.2, ease: "easeOut" }}
        whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      >
        <BookCard
          ageBadge={book.ageBadge}
          authors={book.authors}
          cover={book.cover}
          coverActivateLabel={coverViewLabel}
          coverSeed={book.id}
          formats={book.formats}
          genres={book.genres}
          href={book.href}
          kebab={renderActions(book, true)}
          linkComponent={linkComponent}
          mobileCompact
          onCoverActivate={
            coverMedia
              ? () => onActivateCover({ bookId: book.id, media: coverMedia, title: book.title })
              : undefined
          }
          ownership={book.ownership}
          ownershipTooltip={book.loan?.text}
          progress={book.progress}
          publisher={showPublisher ? book.publisher : undefined}
          rating={book.rating}
          ratingLabel={book.ratingLabel}
          selected={selected}
          series={book.series}
          status={book.status}
          tags={book.tags}
          title={book.title}
        />
      </motion.div>
    </div>
  );
}

function LibraryListRow({
  book,
  linkComponent,
  renderActions,
  selectBookLabel,
  showPublisher,
}: CardRenderProps & {
  book: LibraryBook;
  linkComponent?: LibraryBookLinkComponent;
  showPublisher: boolean;
}) {
  const selected = useLibrarySelectionStore((state) => state.selectedIds.has(book.id));
  const selectionMode = useLibrarySelectionStore((state) => state.selectionMode);
  const toggle = useLibrarySelectionStore((state) => state.toggle);

  return (
    <BookRow
      book={book}
      kebab={renderActions(book)}
      linkComponent={linkComponent}
      mobileCompact
      selected={selected}
      selectionControl={
        selectionMode ? (
          <SelectionCheckbox
            checked={selected}
            label={selectBookLabel(book.title)}
            onToggle={() => toggle(book.id)}
          />
        ) : undefined
      }
      showPublisher={showPublisher}
    />
  );
}

function LibraryNoResults({
  hasActiveFilters,
  onClearAll,
  onClearSearch,
}: Pick<LibraryArchiveViewProps, "hasActiveFilters" | "onClearAll" | "onClearSearch">) {
  const t = useTranslations("books.library");
  const tFilters = useTranslations("common.filters");
  const tSearch = useTranslations("common.collection.search");

  if (hasActiveFilters) {
    return (
      <EmptyState
        onPrimary={onClearAll}
        state={{
          desc: t("noFilteredResults.description"),
          illu: "empty-search",
          primary: { icon: "refresh", label: tFilters("clearAll") },
          title: t("noFilteredResults.title"),
        }}
      />
    );
  }

  return (
    <EmptyState
      onPrimary={onClearSearch}
      state={{
        desc: t("noSearchResults.description"),
        illu: "empty-search",
        illuSize: "sm",
        primary: { icon: "x", label: tSearch("clear") },
        title: t("noSearchResults.title"),
      }}
    />
  );
}

function libraryResultCounts({
  books,
  filteredTotal,
  isError,
  libraryTotal,
  libraryTotalLoading,
}: Pick<
  LibraryArchiveViewProps,
  "books" | "filteredTotal" | "isError" | "libraryTotal" | "libraryTotalLoading"
>): CollectionResultCounts {
  if (isError) return {};
  return {
    baseTotal: libraryTotalLoading ? undefined : libraryTotal,
    filteredTotal,
    loadedCount: books.length,
  };
}

function LibrarySelectionBar({
  actions,
  books,
  onOpenDialog,
}: {
  actions: LibraryActions;
  books: LibraryBook[];
  onOpenDialog: (action: PendingBookAction) => void;
}) {
  const t = useTranslations("books.library");
  const selectedIds = useLibrarySelectionStore((state) => state.selectedIds);
  const clearSelection = useLibrarySelectionStore((state) => state.clear);

  const selectedBookIds = books.filter((book) => selectedIds.has(book.id)).map((book) => book.id);

  function runBulk(action: () => Promise<void>) {
    void action()
      .then(() => clearSelection())
      .catch(() => {});
  }

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {selectedBookIds.length > 0 ? t("bulk.selected", { count: selectedBookIds.length }) : ""}
      </p>

      {selectedBookIds.length > 0 ? (
        <LibraryBulkBar
          count={selectedBookIds.length}
          onAddFavorite={() =>
            runBulk(() => actions.onSetFavorite({ bookIds: selectedBookIds, isFavorite: true }))
          }
          onAddTags={() =>
            onOpenDialog({ bookIds: selectedBookIds, clearSelectionOnSuccess: true, type: "tags" })
          }
          onAddToList={() =>
            onOpenDialog({ bookIds: selectedBookIds, clearSelectionOnSuccess: true, type: "list" })
          }
          onAddToQueue={() => runBulk(() => actions.onAddToQueue(selectedBookIds))}
          onChangeOwnership={() =>
            onOpenDialog({
              bookIds: selectedBookIds,
              clearSelectionOnSuccess: true,
              type: "ownership",
            })
          }
          onChangeReadingStatus={() =>
            onOpenDialog({
              bookIds: selectedBookIds,
              clearSelectionOnSuccess: true,
              type: "readingStatus",
            })
          }
          onClear={clearSelection}
          onDelete={() =>
            onOpenDialog({
              bookIds: selectedBookIds,
              clearSelectionOnSuccess: true,
              type: "delete",
            })
          }
          onRemoveFavorite={() =>
            runBulk(() => actions.onSetFavorite({ bookIds: selectedBookIds, isFavorite: false }))
          }
        />
      ) : null}
    </>
  );
}

function SelectionCheckbox({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <span className="grid size-9 cursor-pointer place-items-center rounded-2xl border border-[color:var(--book-overlay-pill-border)] bg-[var(--book-overlay-pill-surface)] shadow-[var(--book-overlay-pill-shadow)] backdrop-blur-md transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:scale-105 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100">
      <Checkbox aria-label={label} checked={checked} onCheckedChange={onToggle} />
    </span>
  );
}

function staggerDelay(index: number): string {
  return `${Math.min(index * STAGGER_STEP_MS, STAGGER_MAX_MS)}ms`;
}
