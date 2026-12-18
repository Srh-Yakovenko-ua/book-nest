"use client";

import type { Nullable } from "@app/shared";
import type { UseQueryResult } from "@tanstack/react-query";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { LibraryPresence } from "@/features/books/api/use-library-presence";
import type { EmptyStateAction, EmptyStateEntry } from "@/lib/empty-states";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { countEvidence, retryFailedQueries, summaryErrorOwner } from "@/lib/content-state";

import type { NotesArchiveScope } from "../model/notes-archive-config";
import type {
  NotesArchiveEmptyCopy,
  NotesArchiveListState,
} from "../model/notes-archive-list-state";
import type { NotesOverview } from "../model/notes-overview";
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";
import type { NotesContextualColumn } from "./notes-archive-page-shell";
import type { NotesContextualContent } from "./notes-contextual-sidebar";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useNotesFacets } from "../api/use-notes-facets";
import { useNotesOverview } from "../api/use-notes-overview";
import { useNotesSummary } from "../api/use-notes-summary";
import { useSeriesPresence } from "../api/use-series-presence";
import { useIsWideViewport } from "../hooks/use-is-wide-viewport";
import { useNoteRediscoveryImpressions } from "../hooks/use-note-rediscovery-impression";
import { usePostFinishReview } from "../hooks/use-post-finish-review";
import { NOTES_ENTITY_START_HREF } from "../model/notes-archive-config";
import {
  hidesSpoilersByCharacter,
  notesArchiveContentState,
} from "../model/notes-archive-list-state";
import { NOTES_ARCHIVE } from "../model/notes-archive-query";
import { hasContextualBlocks } from "../model/notes-overview";
import { notesArchiveResults } from "../model/notes-results";
import {
  useBookNotesArchiveQuery,
  useSeriesNotesArchiveQuery,
} from "../model/use-notes-archive-query";
import { useNotesSummaryCards } from "../model/use-notes-summary-cards";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchivePageShell } from "./notes-archive-page-shell";
import { NotesArchiveToolbar } from "./notes-archive-toolbar";
import { NotesContextualSidebar, NotesContextualSidebarError } from "./notes-contextual-sidebar";
import { NotesOverviewPanel } from "./notes-overview-panel";
import { NotesSummaryCards } from "./notes-summary-cards";

type NotesArchiveViewProps = {
  scope: NotesArchiveScope;
};

export function NotesArchiveView({ scope }: NotesArchiveViewProps) {
  switch (scope) {
    case "books":
      return <BookNotesArchive />;
    case "series":
      return <SeriesNotesArchive />;
    default:
      return assertNever(scope);
  }
}

function BookNotesArchive() {
  const query = useBookNotesArchiveQuery();
  const libraryPresence = useLibraryPresence();
  return <NotesArchive entityPresence={libraryPresence} query={query} />;
}

function NotesArchive({
  entityPresence,
  query,
}: {
  entityPresence: LibraryPresence;
  query: UseNotesArchiveQueryResult;
}) {
  const t = useTranslations("notes.archive");
  const tBooks = useTranslations("books");
  const router = useRouter();
  const { config } = query;
  const notes = useNotesArchiveList(query.listParams);
  const facets = useNotesFacets(config.scope, query.datasetParams);
  const summary = useNotesSummary(config.scope);
  const overview = useNotesOverview(
    config.scope === "books" ? { scope: "books" } : { scope: "series", series: query.state.series },
  );
  const summaryCards = useNotesSummaryCards(config.scope, summary.data);
  const recordImpression = useNoteRediscoveryImpressions();
  const isWideViewport = useIsWideViewport();
  const archiveRef = useRef<Nullable<HTMLDivElement>>(null);
  const resultsHeadingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);
  const postFinishReview = usePostFinishReview((bookId) => {
    query.showBookNotes(bookId);
    if (!isWideViewport) archiveRef.current?.scrollIntoView({ block: "start" });
  });
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);

  const contextual = notesContextualContent(overview);
  const listContent = notesArchiveContentState({
    base: countEvidence(summary.data?.notesCount),
    criteria: { hasFilters: query.hasFiltersBesidesSearch, hasSearch: query.hasActiveSearch },
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });
  const { activity } = listContent.content;
  const listFailed = listContent.content.base.kind === "error";
  const archiveState = withEntityPresence({
    listState: listContent.state,
    presence: entityPresence,
  });
  const chrome = collectionChrome({
    baseTotal: summary.data?.notesCount,
    hasQuery: query.hasActiveFilters || query.hasActiveSearch,
    initialError: listFailed,
  });
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: summary.isLoadingError });
  const hasNoEntities = entityPresence.kind === "ready" && entityPresence.total === 0;
  const noEntitiesAction = {
    books: { icon: "plus", label: tBooks("firstBook.cta") },
    series: { icon: "layers", label: t("series.noEntities.cta") },
  } satisfies Record<NotesArchiveScope, EmptyStateAction>;
  const libraryEmptyState: EmptyStateEntry = hasNoEntities
    ? {
        desc: t(`${config.scope}.noEntities.description`),
        illu: "empty-notes",
        primary: noEntitiesAction[config.scope],
        title: t(`${config.scope}.noEntities.title`),
      }
    : {
        desc: t(`${config.scope}.empty.description`),
        illu: "empty-notes",
        primary: chrome.showTools ? undefined : { icon: "plus", label: t("empty.cta") },
        title: t(`${config.scope}.empty.title`),
      };
  const emptyCopy: NotesArchiveEmptyCopy = { library: libraryEmptyState };

  function addFromEmptyLibrary() {
    if (hasNoEntities) {
      router.push(NOTES_ENTITY_START_HREF[config.scope]);
      return;
    }
    setCreateOpen(true);
  }

  function clearAll() {
    query.clearAll();
    setSearchResetKey((key) => key + 1);
  }

  function clearSearch() {
    query.setSearch("");
    setSearchResetKey((key) => key + 1);
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    clearSearch();
    searchInputRef.current?.focus();
  }

  function loadMoreNotes() {
    if (activity.canLoadMore) void notes.fetchNextPage();
  }

  function retryArchive() {
    if (entityPresence.kind === "error") entityPresence.retry();
    if (summaryOwner === "collection") {
      retryFailedQueries([notes, summary]);
      return;
    }
    if (notes.isLoadingError) void notes.refetch();
  }

  const isRetryingOverview = overview.isPending && overview.errorUpdateCount > 0;
  const mobileOverview =
    summary.isLoadingError && contextual === null && !isRetryingOverview ? null : (
      <NotesOverviewPanel
        contextual={contextual}
        isLoading={summary.isPending || overview.isPending}
        postFinishReview={postFinishReview}
        recordImpression={recordImpression}
        summaryCards={summary.isLoadingError ? null : summaryCards}
      />
    );

  return (
    <NotesArchivePageShell
      archive={
        <>
          <RefetchErrorBanner
            state={
              activity.refetchFailed
                ? {
                    isRetrying: activity.update === "refreshing",
                    onRetry: () => void notes.refetch(),
                  }
                : null
            }
          />
          <NotesArchiveContent
            autoLoad={activity.canLoadMore}
            emptyCopy={emptyCopy}
            onAddNote={addFromEmptyLibrary}
            onClearFilters={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onLoadMore={loadMoreNotes}
            onRetry={withRetryFocus(retryArchive)}
            retryButtonRef={retryButtonRef}
            state={archiveState}
            view={query.state.view}
          />
        </>
      }
      archiveRef={archiveRef}
      contextual={contextualColumn()}
      createAction={
        chrome.showTools ? (
          <Button className="self-start sm:self-auto" onClick={() => setCreateOpen(true)}>
            <UiIcon name="plus" size={16} />
            {t("addNote")}
          </Button>
        ) : null
      }
      dialogs={
        <NoteFormDialog
          onOpenChange={setCreateOpen}
          open={isCreateOpen}
          target={{ entityType: config.entityType, mode: "pick" }}
        />
      }
      resultsHeadingRef={resultsHeadingRef}
      resultsTitle={t("resultsTitle")}
      subtitle={t(`${config.scope}.subtitle`)}
      summary={
        chrome.showMetrics && summaryOwner !== "collection" ? (
          <NotesSummaryCards
            cards={summaryCards}
            isError={summary.isLoadingError}
            isLoading={summary.isPending}
            mobileAction={mobileOverview}
            onRetry={() => void summary.refetch()}
            refetchError={
              summary.isRefetchError
                ? { isRetrying: summary.isRefetching, onRetry: () => void summary.refetch() }
                : null
            }
          />
        ) : null
      }
      title={t(`${config.scope}.title`)}
      toolbar={archiveToolbar()}
    />
  );

  function archiveToolbar() {
    if (!chrome.showTools) return null;
    if (notes.isPending) {
      return (
        <CollectionToolbarSkeleton
          filters
          quickFilters={NOTES_ARCHIVE.quickFilters.length}
          results
          search
          sort
          variant="full"
          view={config.hasViewSwitch}
        />
      );
    }
    return (
      <NotesArchiveToolbar
        facets={facets}
        onClearAll={clearAll}
        query={query}
        results={notesArchiveResults({
          baseTotal: summary.data?.notesCount,
          content: listContent.content,
          hasCriteria: query.hasActiveFilters,
          list: notes,
        })}
        searchInputRef={searchInputRef}
        searchResetKey={searchResetKey}
        variant="full"
      />
    );
  }

  function contextualColumn(): NotesContextualColumn {
    if (!isWideViewport || !chrome.showMetrics) return { kind: "hidden" };
    if (overview.isPending) return { kind: "loading" };
    if (contextual === null) return { kind: "hidden" };
    if (contextual.kind === "error") {
      return {
        content: <NotesContextualSidebarError onRetry={contextual.onRetry} />,
        kind: "visible",
      };
    }
    return {
      content: (
        <div className="flex min-w-0 flex-col gap-2.5">
          <RefetchErrorBanner className="py-1.5 text-xs" state={contextual.refetchError} />
          <NotesContextualSidebar
            overview={contextual.overview}
            postFinishReview={postFinishReview}
            recordImpression={recordImpression}
          />
        </div>
      ),
      kind: "visible",
    };
  }
}

function notesContextualContent(
  overview: Pick<
    UseQueryResult<NotesOverview>,
    "data" | "isLoadingError" | "isRefetchError" | "isRefetching" | "refetch"
  >,
): Nullable<NotesContextualContent> {
  if (overview.isLoadingError) return { kind: "error", onRetry: () => void overview.refetch() };
  if (overview.data === undefined || !hasContextualBlocks(overview.data)) return null;
  return {
    kind: "ready",
    overview: overview.data,
    refetchError: overview.isRefetchError
      ? { isRetrying: overview.isRefetching, onRetry: () => void overview.refetch() }
      : null,
  };
}

function SeriesNotesArchive() {
  const query = useSeriesNotesArchiveQuery();
  const seriesPresence = useSeriesPresence();
  return <NotesArchive entityPresence={seriesPresence} query={query} />;
}

function withEntityPresence({
  listState,
  presence,
}: {
  listState: NotesArchiveListState;
  presence: LibraryPresence;
}): NotesArchiveListState {
  if (listState.kind !== "empty" || listState.reason !== "library") return listState;

  switch (presence.kind) {
    case "error":
      return { kind: "error" };
    case "pending":
      return { kind: "loading" };
    case "ready":
      return listState;
    default:
      return assertNever(presence);
  }
}
