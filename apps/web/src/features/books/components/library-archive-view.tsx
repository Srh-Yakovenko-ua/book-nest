"use client";

import type { MediaView, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { BOOK_BULK_LIMITS } from "@app/shared";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { ContentActivity, EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { SelectableSurface } from "@/components/bulk-selection/selectable-surface";
import {
  SelectionProvider,
  usePublishLoaded,
  useSelection,
} from "@/components/bulk-selection/selection-context";
import { SelectionHeader } from "@/components/bulk-selection/selection-controls";
import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { BookCard } from "@/components/ui/book-card";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { withPresenceRetry } from "@/lib/collection-presence";
import { contentResultsStatus } from "@/lib/collection-results";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LibraryBooksPage } from "../api/use-books";
import type { LibraryPresence } from "../api/use-library-presence";
import type {
  BookDialogRequest,
  LibraryActions,
  PendingBookAction,
} from "../model/book-card-actions";
import type { LibraryBook, LibraryBookLinkComponent } from "../model/library-book";
import type { LibraryViewMode } from "../model/library-query";
import type { LibraryInvalidRange } from "../model/use-library-query";

import { bookKeys } from "../api/book-keys";
import { useCollectionDialogFocus } from "../hooks/use-collection-dialog-focus";
import { libraryArrival } from "../model/library-arrival";
import { BookActionDialogs } from "./book-action-dialogs";
import { BookBulkActions } from "./book-bulk-actions";
import { BookCardActions } from "./book-card-actions";
import { BookRow } from "./book-row";
import {
  LIBRARY_ARCHIVE_LAYOUT,
  LibraryArchiveSkeleton,
  staggerDelay,
} from "./library-archive-skeleton";
import { LibraryArchiveToolbar, type LibraryToolbarControls } from "./library-archive-toolbar";
import { LibraryCoverViewer } from "./library-cover-viewer";
import { LibraryInvalidRangeState } from "./library-invalid-range-state";

export type LibraryArchiveViewProps = LibraryToolbarControls & {
  actions: LibraryActions;
  allShownLabel: string;
  baseTotal: number | undefined;
  books: LibraryBook[];
  contentState: ResolvedContentState;
  coverViewLabel: string;
  emptyState: EmptyStateEntry;
  emptyStatePrecondition?: LibraryPresence;
  errorState: EmptyStateEntry;
  filteredTotal?: number;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasUnreadSave?: boolean;
  header?: ReactNode;
  invalidRange: Nullable<LibraryInvalidRange>;
  linkComponent?: LibraryBookLinkComponent;
  loadMoreErrorLabel: string;
  onAddBook?: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onEmptySecondary?: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onRetryRefetch: () => void;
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

type LibraryContentProps = CardRenderProps &
  LibraryArchiveViewProps & { retryButtonRef: Ref<HTMLButtonElement> };

type LibraryResultsProps = CardRenderProps & {
  activity: ContentActivity;
  allShownLabel: string;
  books: LibraryBook[];
  coverViewLabel: string;
  linkComponent?: LibraryBookLinkComponent;
  loadMoreErrorLabel: string;
  onLoadMore: () => void;
  showPublisher?: boolean;
  view: LibraryViewMode;
};

const LIBRARY_SOURCE = {
  booksOf: (page: LibraryBooksPage) => page.items,
  queryKey: bookKeys.lists,
} as const;

export function LibraryArchiveView(props: LibraryArchiveViewProps) {
  return (
    <SelectionProvider cap={BOOK_BULK_LIMITS.bookIdsMax} unit="books">
      <LibraryArchive {...props} />
    </SelectionProvider>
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
    <div className={LIBRARY_ARCHIVE_LAYOUT.grid} data-book-collection>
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

function chromeBaseTotal({
  baseTotal,
  contentState: { base },
}: {
  baseTotal: number | undefined;
  contentState: ResolvedContentState;
}): number | undefined {
  if (base.kind === "empty" && base.reason === "initial") return 0;
  if (base.kind === "ready" && baseTotal === 0) return undefined;
  return baseTotal;
}

function LibraryArchive(props: LibraryArchiveViewProps) {
  const {
    actions,
    baseTotal,
    books,
    contentState,
    emptyStatePrecondition,
    hasActiveFilters,
    hasActiveSearch,
    hasUnreadSave,
    header,
    invalidRange,
    onClearAll,
    onClearSearch,
    onRetry,
    onRetryRefetch,
    sidebar,
  } = props;
  const { activity } = contentState;

  const t = useTranslations("books.library");
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  useEffect(() => {
    if (libraryArrival.consumeHeadingFocus()) resultsHeadingRef.current?.focus();
  }, []);
  const [pending, setPending] = useState<null | PendingBookAction>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);

  const visibleBookIdsKey = books.map((book) => book.id).join("\n");
  const dialogFocus = useCollectionDialogFocus({
    fallbackRef: resultsHeadingRef,
    isDialogOpen: pending !== null,
    itemsKey: visibleBookIdsKey,
  });

  usePublishLoaded({
    isTransitioning:
      activity.update === "updating-criteria" || contentState.base.kind === "loading",
    items: books.map(({ id }) => ({ id })),
  });

  const renderActions = (book: LibraryBook, compact?: boolean) => (
    <BookCardActions actions={actions} book={book} compact={compact} onOpenDialog={openDialog} />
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

  const isSelecting = useSelection((state) => state.mode);
  const chrome = collectionChrome({
    baseTotal: chromeBaseTotal({ baseTotal, contentState }),
    hasQuery: hasActiveSearch || hasActiveFilters,
    initialError: invalidRange === null && contentState.base.kind === "error",
  });

  function openDialog({ action, opener }: BookDialogRequest) {
    dialogFocus.rememberOpener(opener);
    setPending(action);
  }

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

      {chrome.showTools || isSelecting ? (
        <LibraryArchiveToolbar
          {...props}
          onClearAll={clearAll}
          resultCounts={invalidRange === null ? libraryResultCounts(props) : null}
          resultsStatus={contentResultsStatus(contentState)}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("resultsTitle")}
          </h2>
          <RefetchErrorBanner
            state={
              activity.refetchFailed
                ? {
                    hasUnreadSave,
                    isRetrying: activity.update === "refreshing",
                    onRetry: onRetryRefetch,
                  }
                : null
            }
          />
          <SelectionHeader />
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
        {chrome.showMetrics ? sidebar : null}
      </div>

      <BookBulkActions books={books} source={LIBRARY_SOURCE} />

      <BookActionDialogs
        actions={actions}
        knownBooks={new Map(books.map((book) => [book.id, book] as const))}
        onClose={() => setPending(null)}
        pending={pending}
      />
    </div>
  );
}

function LibraryContent({
  allShownLabel,
  books,
  contentState: { activity, base },
  coverViewLabel,
  emptyState,
  emptyStatePrecondition,
  errorState,
  invalidRange,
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
  showPublisher,
  view,
}: LibraryContentProps) {
  if (invalidRange) {
    return <LibraryInvalidRangeState {...invalidRange} />;
  }

  switch (base.kind) {
    case "empty":
      return (
        <LibraryEmpty
          emptyState={emptyState}
          errorState={errorState}
          onAddBook={onAddBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onEmptySecondary={onEmptySecondary}
          precondition={emptyStatePrecondition}
          reason={base.reason}
          retryButtonRef={retryButtonRef}
          view={view}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
        </div>
      );
    case "loading":
      return <LibraryArchiveSkeleton view={view} />;
    case "ready":
      return (
        <LibraryResults
          activity={activity}
          allShownLabel={allShownLabel}
          books={books}
          coverViewLabel={coverViewLabel}
          linkComponent={linkComponent}
          loadMoreErrorLabel={loadMoreErrorLabel}
          onLoadMore={onLoadMore}
          renderActions={renderActions}
          selectBookLabel={selectBookLabel}
          showPublisher={showPublisher}
          view={view}
        />
      );
    default:
      return assertNever(base);
  }
}

function LibraryEmpty({
  emptyState,
  errorState,
  onAddBook,
  onClearAll,
  onClearSearch,
  onEmptySecondary,
  precondition,
  reason,
  retryButtonRef,
  view,
}: Pick<
  LibraryArchiveViewProps,
  | "emptyState"
  | "errorState"
  | "onAddBook"
  | "onClearAll"
  | "onClearSearch"
  | "onEmptySecondary"
  | "view"
> & {
  precondition?: LibraryPresence;
  reason: EmptyReason;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("books.library");
  const tContent = useTranslations("common.contentState");
  const tSearch = useTranslations("common.collection.search");

  switch (reason) {
    case "combined":
      return (
        <EmptyState
          onPrimary={onClearAll}
          state={{
            desc: tContent("combined.description"),
            illu: "empty-search",
            primary: { icon: "refresh", label: tContent("clearAllCriteria") },
            title: tContent("combined.title"),
          }}
        />
      );
    case "contextual":
    case "initial":
      return (
        <LibraryEmptyCollection
          emptyState={emptyState}
          errorState={errorState}
          onAddBook={onAddBook}
          onEmptySecondary={onEmptySecondary}
          precondition={precondition}
          retryButtonRef={retryButtonRef}
          view={view}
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
    case "search":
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
    default:
      return assertNever(reason);
  }
}

function LibraryEmptyCollection({
  emptyState,
  errorState,
  onAddBook,
  onEmptySecondary,
  precondition,
  retryButtonRef,
  view,
}: Pick<
  LibraryArchiveViewProps,
  "emptyState" | "errorState" | "onAddBook" | "onEmptySecondary" | "view"
> & {
  precondition?: LibraryPresence;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  if (precondition?.kind === "pending") return <LibraryArchiveSkeleton view={view} />;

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
  const coverMedia = book.coverMedia;

  return (
    <div
      className="relative grid motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      style={{ animationDelay: staggerDelay(index) }}
    >
      <SelectableSurface id={book.id} label={selectBookLabel(book.title)} layout="corner">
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
            series={book.series}
            status={book.status}
            tags={book.tags}
            title={book.title}
          />
        </motion.div>
      </SelectableSurface>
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
  return (
    <SelectableSurface id={book.id} label={selectBookLabel(book.title)} layout="leading">
      <BookRow
        book={book}
        kebab={renderActions(book)}
        linkComponent={linkComponent}
        mobileCompact
        showPublisher={showPublisher}
      />
    </SelectableSurface>
  );
}

function libraryResultCounts({
  baseTotal,
  books,
  contentState,
  filteredTotal,
}: Pick<
  LibraryArchiveViewProps,
  "baseTotal" | "books" | "contentState" | "filteredTotal"
>): CollectionResultCounts {
  if (contentState.base.kind === "error") return {};
  return { baseTotal, filteredTotal, loadedCount: books.length };
}

function LibraryResults({
  activity,
  allShownLabel,
  books,
  coverViewLabel,
  linkComponent,
  loadMoreErrorLabel,
  onLoadMore,
  renderActions,
  selectBookLabel,
  showPublisher = true,
  view,
}: LibraryResultsProps) {
  const [activeCover, setActiveCover] = useState<ActiveCover | null>(null);

  function loadMore() {
    if (activity.canLoadMore) onLoadMore();
  }

  return (
    <div className="flex flex-col gap-6">
      <RefreshingRegion isRefreshing={activity.update === "updating-criteria"}>
        {view === "list" ? (
          <div className={LIBRARY_ARCHIVE_LAYOUT.list} data-book-collection>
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
          allShownLabel={activity.allShown ? allShownLabel : undefined}
          autoLoad={activity.canLoadMore}
          errorLabel={loadMoreErrorLabel}
          onLoadMore={loadMore}
          state={activity.pagination}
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
