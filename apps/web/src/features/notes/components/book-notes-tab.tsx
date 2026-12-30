"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { BookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { useBookTabScrollAnchor } from "@/hooks/use-book-tab-scroll-anchor";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { countEvidence } from "@/lib/content-state";

import type { NoteEntityRef } from "../model/note-entity";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useRereadNotes } from "../api/use-reread-notes";
import { useUnreadNoteSave } from "../api/use-unread-note-save";
import {
  hidesSpoilersByCharacter,
  notesArchiveContentState,
} from "../model/notes-archive-list-state";
import { notesArchiveResults } from "../model/notes-results";
import { useBookNotesEmptyCopy } from "../model/use-book-notes-empty-copy";
import { useBookNotesTabQuery } from "../model/use-book-notes-tab-query";
import { BookNotesToolbar } from "./book-notes-toolbar";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";

type BookNotesTabProps = {
  book: BookDetailsView;
  scrollMemory: BookTabScrollMemory;
};

export function BookNotesTab({ book, scrollMemory }: BookNotesTabProps) {
  const t = useTranslations("notes");
  const query = useBookNotesTabQuery(book.id);
  const notes = useNotesArchiveList(query.listParams);
  const hasUnreadSave = useUnreadNoteSave(notes);
  const rereadNotes = useRereadNotes();
  const emptyCopy = useBookNotesEmptyCopy();
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);
  const criteriaKey = JSON.stringify(query.listParams);

  const listContent = notesArchiveContentState({
    base: "unknown",
    context: countEvidence(book.notesCount),
    criteria: { hasFilters: query.hasFiltersBesidesSearch, hasSearch: query.hasActiveSearch },
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });
  const { activity, base } = listContent.content;
  const showToolbar =
    query.hasActiveFilters ||
    base.kind === "ready" ||
    (base.kind === "loading" && book.notesCount > 0);

  useBookTabScrollAnchor({
    bookId: book.id,
    cardAttribute: "data-note-id",
    containerRef: resultsStartRef,
    criteriaKey,
    isListRendered: base.kind === "ready" && activity.update !== "updating-criteria",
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

  function loadMoreNotes() {
    if (activity.canLoadMore) void notes.fetchNextPage();
  }

  return (
    <section
      aria-labelledby="book-notes-heading"
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-5"
      ref={resultsStartRef}
    >
      <DetailSectionHeader
        actions={
          <Button onClick={() => setCreateOpen(true)} ref={addButtonRef} size="card">
            <UiIcon name="plus" size={16} />
            {t("archive.addNote")}
          </Button>
        }
        id="book-notes-heading"
        ref={headingRef}
        title={t("bookTab.tab")}
      />

      {showToolbar ? (
        <BookNotesToolbar
          bookId={book.id}
          onClearAll={clearAll}
          query={query}
          results={notesArchiveResults({
            baseTotal: book.notesCount,
            content: listContent.content,
            hasCriteria: query.hasActiveFilters,
            list: notes,
          })}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

      <RefetchErrorBanner
        state={
          activity.refetchFailed
            ? {
                hasUnreadSave,
                isRetrying: activity.update === "refreshing",
                onRetry: rereadNotes,
              }
            : null
        }
      />

      <NotesArchiveContent
        autoLoad={activity.canLoadMore}
        deleteFocusFallbackRef={headingRef}
        emptyCopy={emptyCopy}
        loadMoreFocus="none"
        onAddNote={() => setCreateOpen(true)}
        onClearFilters={clearAllFromNoResults}
        onClearSearch={clearSearchFromNoResults}
        onLoadMore={loadMoreNotes}
        onRetry={withRetryFocus(() => void notes.refetch())}
        retryButtonRef={retryButtonRef}
        state={listContent.state}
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
