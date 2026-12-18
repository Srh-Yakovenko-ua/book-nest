"use client";

import type { Nullable } from "@app/shared";
import type { Ref, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { assertNever } from "@/lib/assert-never";

import type {
  NotesArchiveEmptyCopy,
  NotesArchiveEmptyReason,
  NotesArchiveListState,
} from "../model/notes-archive-list-state";
import type { NoteCardCharacterContext } from "./note-archive-card";
import type { NoteCardLayout } from "./note-card-layout";

import { NoteArchiveCard } from "./note-archive-card";
import { NOTE_CARD_FOCUS_TARGET } from "./note-card-layout";
import { NoteCardSkeleton } from "./note-card-skeleton";
import { NotesErrorState } from "./notes-error-state";

const NOTES_ARCHIVE_LIST = {
  firstCardControl: NOTE_CARD_FOCUS_TARGET,
  skeletonCount: 6,
} as const;

const NOTES_ARCHIVE_GRID = {
  embedded: "grid grid-cols-1 gap-4",
  grid: "grid grid-cols-1 items-start gap-4 @xl:grid-cols-2",
  list: "grid grid-cols-1 gap-4",
} as const satisfies Record<NotesArchiveLayout, string>;

type NotesArchiveContentProps = {
  addButtonRef?: Ref<HTMLButtonElement>;
  autoLoad?: boolean;
  characterContext?: NoteCardCharacterContext;
  deleteFocusFallbackRef?: RefObject<Nullable<HTMLElement>>;
  emptyCopy?: NotesArchiveEmptyCopy;
  loadMoreFocus?: NotesArchiveLoadMoreFocus;
  onAddNote: () => void;
  onClearFilters: () => void;
  onClearSearch: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  retryButtonRef?: Ref<HTMLButtonElement>;
  state: NotesArchiveListState;
  view: NotesArchiveLayout;
};

type NotesArchiveLayout = Exclude<NoteCardLayout, "compact">;

type NotesArchiveLoadMoreFocus = "first-new-note" | "none";

export function NotesArchiveContent({
  addButtonRef,
  autoLoad = true,
  characterContext,
  deleteFocusFallbackRef,
  emptyCopy,
  loadMoreFocus = "first-new-note",
  onAddNote,
  onClearFilters,
  onClearSearch,
  onLoadMore,
  onRetry,
  retryButtonRef,
  state,
  view,
}: NotesArchiveContentProps) {
  const emptyActions = {
    combined: onClearFilters,
    filters: onClearFilters,
    library: onAddNote,
    search: onClearSearch,
    spoilerCharacters: onClearFilters,
  } satisfies Record<NotesArchiveEmptyReason, () => void>;

  switch (state.kind) {
    case "empty":
      return (
        <NotesArchiveEmpty
          addButtonRef={addButtonRef}
          copy={emptyCopy}
          onPrimary={emptyActions[state.reason]}
          reason={state.reason}
        />
      );
    case "error":
      return <NotesErrorState onRetry={onRetry} retryButtonRef={retryButtonRef} />;
    case "loading":
      return <NotesArchiveSkeleton view={view} />;
    case "ready":
      return (
        <NotesArchiveList
          autoLoad={autoLoad}
          characterContext={characterContext}
          deleteFocusFallbackRef={deleteFocusFallbackRef}
          loadMoreFocus={loadMoreFocus}
          onLoadMore={onLoadMore}
          state={state}
          view={view}
        />
      );
    default:
      return assertNever(state);
  }
}

function NotesArchiveEmpty({
  addButtonRef,
  copy,
  onPrimary,
  reason,
}: {
  addButtonRef: Ref<HTMLButtonElement> | undefined;
  copy: NotesArchiveEmptyCopy | undefined;
  onPrimary: () => void;
  reason: NotesArchiveEmptyReason;
}) {
  const t = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const tFilters = useTranslations("common.filters");

  const archiveCopy: Record<NotesArchiveEmptyReason, EmptyStateEntry> = {
    combined: {
      desc: tCommon("contentState.combined.description"),
      illu: "empty-search",
      primary: { icon: "refresh", label: tCommon("contentState.clearAllCriteria") },
      title: tCommon("contentState.combined.title"),
    },
    filters: {
      desc: t("emptyFilters.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("emptyFilters.title"),
    },
    library: {
      desc: t("empty.description"),
      illu: "empty-notes",
      primary: { icon: "plus", label: t("empty.cta") },
      title: t("empty.title"),
    },
    search: {
      desc: t("emptySearch.description"),
      illu: "empty-search",
      primary: { icon: "x", label: t("toolbar.searchClear") },
      title: t("emptySearch.title"),
    },
    spoilerCharacters: {
      desc: t("emptySpoilerCharacters.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("emptySpoilerCharacters.title"),
    },
  };

  return (
    <EmptyState
      onPrimary={onPrimary}
      primaryRef={reason === "library" ? addButtonRef : undefined}
      state={copy?.[reason] ?? archiveCopy[reason]}
    />
  );
}

function NotesArchiveList({
  autoLoad,
  characterContext,
  deleteFocusFallbackRef,
  loadMoreFocus,
  onLoadMore,
  state,
  view,
}: {
  autoLoad: boolean;
  characterContext: NoteCardCharacterContext | undefined;
  deleteFocusFallbackRef: RefObject<Nullable<HTMLElement>> | undefined;
  loadMoreFocus: NotesArchiveLoadMoreFocus;
  onLoadMore: () => void;
  state: Extract<NotesArchiveListState, { kind: "ready" }>;
  view: NotesArchiveLayout;
}) {
  const t = useTranslations("notes.archive");
  const [firstNewNoteIndex, setFirstNewNoteIndex] = useState<Nullable<number>>(null);

  function loadMore() {
    const isExplicitRetry = state.nextPage === "error";
    if (loadMoreFocus === "first-new-note" || isExplicitRetry) {
      setFirstNewNoteIndex(state.notes.length);
    }
    onLoadMore();
  }

  function focusFirstNewNote(item: Nullable<HTMLLIElement>) {
    if (item === null) return;
    item.querySelector<HTMLElement>(NOTES_ARCHIVE_LIST.firstCardControl)?.focus();
    setFirstNewNoteIndex(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <RefreshingRegion isRefreshing={state.isRefreshing}>
        <div className="@container">
          <ul className={NOTES_ARCHIVE_GRID[view]}>
            {state.notes.map((note, index) => (
              <li
                className="min-w-0"
                data-note-id={note.id}
                key={note.id}
                ref={index === firstNewNoteIndex ? focusFirstNewNote : undefined}
              >
                <NoteArchiveCard
                  characterContext={characterContext}
                  deleteFocusFallbackRef={deleteFocusFallbackRef}
                  layout={view}
                  note={note}
                />
              </li>
            ))}
          </ul>
        </div>
      </RefreshingRegion>

      <InfiniteScrollFooter
        autoLoad={autoLoad}
        errorFocus={loadMoreFocus === "none" ? "none" : "retry"}
        errorLabel={t("loadMoreError")}
        onLoadMore={loadMore}
        state={state.nextPage}
      />
    </div>
  );
}

function NotesArchiveSkeleton({ view }: { view: NotesArchiveLayout }) {
  const t = useTranslations("notes.states");

  return (
    <div aria-busy aria-label={t("loading")} className="@container">
      <div className={NOTES_ARCHIVE_GRID[view]}>
        {Array.from({ length: NOTES_ARCHIVE_LIST.skeletonCount }, (_, index) => (
          <NoteCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
