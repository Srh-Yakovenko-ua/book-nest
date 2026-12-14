"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { BookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";
import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useBookTabScrollAnchor } from "@/hooks/use-book-tab-scroll-anchor";
import { useRetryFocus } from "@/hooks/use-retry-focus";

import type { NoteEntityRef } from "../model/note-entity";
import type { NotesArchiveListState } from "../model/notes-archive-list-state";
import type { UseBookNotesTabQueryResult } from "../model/use-book-notes-tab-query";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { useBookNotesEmptyCopy } from "../model/use-book-notes-empty-copy";
import { useBookNotesTabQuery } from "../model/use-book-notes-tab-query";
import { BookNotesResultsStatus } from "./book-notes-results-status";
import { BookNotesToolbar } from "./book-notes-toolbar";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";

type BookNotesList = ReturnType<typeof useNotesArchiveList>;

type BookNotesListStateInput = {
  notes: BookNotesList;
  query: Pick<UseBookNotesTabQueryResult, "hasActiveFilters" | "hasActiveSearch" | "listParams">;
};

type BookNotesTabProps = {
  book: BookDetailsView;
  scrollMemory: BookTabScrollMemory;
};

export function BookNotesTab({ book, scrollMemory }: BookNotesTabProps) {
  const t = useTranslations("notes");
  const tCommon = useTranslations("common");
  const query = useBookNotesTabQuery(book.id);
  const notes = useNotesArchiveList(query.listParams);
  const emptyCopy = useBookNotesEmptyCopy({
    hasFiltersBesidesSearch: query.hasFiltersBesidesSearch,
  });
  const [isCreateOpen, setCreateOpen] = useState(false);
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);
  const criteriaKey = JSON.stringify(query.listParams);

  const listState = bookNotesListState({ notes, query });
  const isEmptyBook = listState.kind === "empty" && listState.reason === "library";
  const hasCriteria = query.hasActiveSearch || query.hasFiltersBesidesSearch;
  const showTools =
    !isEmptyBook && (notes.data !== undefined || hasCriteria || book.notesCount > 0);
  const totalCount = notes.data?.pages[0]?.totalCount;

  useBookTabScrollAnchor({
    bookId: book.id,
    cardAttribute: "data-note-id",
    containerRef: resultsStartRef,
    criteriaKey,
    isListRendered: listState.kind === "ready",
    memory: scrollMemory,
  });

  const entity: NoteEntityRef = {
    book: {
      author: book.authors[0]?.name ?? null,
      cover: book.cover ?? null,
      id: book.id,
      title: book.title,
    },
    type: "book",
  };

  function counter(): Nullable<string> {
    if (!showTools) return null;
    if (!hasCriteria) {
      return book.notesCount > 0 ? t("bookTab.count", { count: book.notesCount }) : null;
    }
    if (listState.kind === "loading") return tCommon("updating");
    if (listState.kind === "error" || totalCount === undefined) return null;
    return t("bookTab.foundOf", { found: totalCount, total: book.notesCount });
  }

  return (
    <section
      aria-labelledby="book-notes-heading"
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-5"
      ref={resultsStartRef}
    >
      <DetailSectionHeader
        actions={
          showTools ? (
            <Button onClick={() => setCreateOpen(true)} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {t("archive.addNote")}
            </Button>
          ) : null
        }
        description={counter()}
        id="book-notes-heading"
        ref={headingRef}
        title={t("bookTab.tab")}
      />

      <BookNotesResultsStatus
        emptyCopy={emptyCopy}
        state={listState}
        totalCount={totalCount ?? 0}
      />

      {showTools ? <BookNotesToolbar bookId={book.id} query={query} /> : null}

      <NotesArchiveContent
        addButtonRef={addButtonRef}
        emptyCopy={emptyCopy}
        loadMoreFocus="none"
        onAddNote={() => setCreateOpen(true)}
        onClearFilters={query.clearFilters}
        onClearSearch={query.hasFiltersBesidesSearch ? query.clearAll : () => query.setSearch("")}
        onLoadMore={() => void notes.fetchNextPage()}
        onRetry={withRetryFocus(() => void notes.refetch())}
        retryButtonRef={retryButtonRef}
        state={listState}
        view="embedded"
      />

      <NoteFormDialog
        fallbackFocusRef={headingRef}
        onOpenChange={setCreateOpen}
        open={isCreateOpen}
        returnFocusRef={addButtonRef}
        target={{ entity, mode: "preselected" }}
      />
    </section>
  );
}

function bookNotesListState({ notes, query }: BookNotesListStateInput): NotesArchiveListState {
  if (notes.isPlaceholderData) return { kind: "loading" };

  const state = notesArchiveListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });

  return state.kind === "ready" ? { ...state, nextPage: toLoadMoreState(notes) } : state;
}

function toLoadMoreState(notes: BookNotesList): InfiniteScrollState {
  if (notes.isFetchingNextPage) return "loading";
  if (notes.isFetchNextPageError) return "error";
  if (!notes.hasNextPage) return "none";
  return notes.isFetching ? "loading" : "idle";
}
