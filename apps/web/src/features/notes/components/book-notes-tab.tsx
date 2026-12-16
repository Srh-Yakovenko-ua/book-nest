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
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { notesResults } from "../model/notes-results";
import { useBookNotesEmptyCopy } from "../model/use-book-notes-empty-copy";
import { useBookNotesTabQuery } from "../model/use-book-notes-tab-query";
import { BookNotesToolbar } from "./book-notes-toolbar";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";

type BookNotesList = ReturnType<typeof useNotesArchiveList>;

type BookNotesListStateInput = {
  notes: BookNotesList;
  query: Pick<UseNotesArchiveQueryResult, "hasActiveFilters" | "hasActiveSearch" | "listParams">;
};

type BookNotesTabProps = {
  book: BookDetailsView;
  scrollMemory: BookTabScrollMemory;
};

export function BookNotesTab({ book, scrollMemory }: BookNotesTabProps) {
  const t = useTranslations("notes");
  const query = useBookNotesTabQuery(book.id);
  const notes = useNotesArchiveList(query.listParams);
  const emptyCopy = useBookNotesEmptyCopy({
    hasFiltersBesidesSearch: query.hasFiltersBesidesSearch,
  });
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);
  const criteriaKey = JSON.stringify(query.listParams);

  const listState = bookNotesListState({ notes, query });
  const isEmptyBook = listState.kind === "empty" && listState.reason === "library";
  const showTools =
    !isEmptyBook && (notes.data !== undefined || query.hasActiveFilters || book.notesCount > 0);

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
        id="book-notes-heading"
        ref={headingRef}
        title={t("bookTab.tab")}
      />

      {showTools ? (
        <BookNotesToolbar
          bookId={book.id}
          onClearAll={clearAll}
          query={query}
          results={notesResults({
            baseTotal: book.notesCount,
            hasCriteria: query.hasActiveFilters,
            list: notes,
          })}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

      <NotesArchiveContent
        addButtonRef={addButtonRef}
        emptyCopy={emptyCopy}
        loadMoreFocus="none"
        onAddNote={() => setCreateOpen(true)}
        onClearFilters={clearAllFromNoResults}
        onClearSearch={
          query.hasFiltersBesidesSearch ? clearAllFromNoResults : clearSearchFromNoResults
        }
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
