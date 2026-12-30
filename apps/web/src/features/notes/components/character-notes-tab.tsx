"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useRef, useState } from "react";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { countEvidence } from "@/lib/content-state";

import type { CharacterNotesToolbar } from "../model/character-notes-chrome";
import type { NoteCharacterContext } from "../model/note-characters";
import type { NoteFormTarget } from "../model/note-form-target";
import type { CharacterNotesTabScope } from "../model/use-character-notes-tab-query";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useNotesFacets } from "../api/use-notes-facets";
import { useRereadNotes } from "../api/use-reread-notes";
import { useUnreadNoteSave } from "../api/use-unread-note-save";
import { characterNotesChrome } from "../model/character-notes-chrome";
import {
  hidesSpoilersByCharacter,
  notesArchiveContentState,
} from "../model/notes-archive-list-state";
import { NOTES_ARCHIVE } from "../model/notes-archive-query";
import { notesArchiveResults } from "../model/notes-results";
import { useCharacterNotesEmptyCopy } from "../model/use-character-notes-empty-copy";
import { useCharacterNotesTabQuery } from "../model/use-character-notes-tab-query";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchiveToolbar } from "./notes-archive-toolbar";

type CharacterNotesTabProps = {
  characterTotal: Nullable<number>;
  context: NoteCharacterContext;
  contextControl: ReactNode;
  onShowAllBooks: Nullable<() => void>;
  scope: CharacterNotesTabScope;
  unfilteredTotal: Nullable<number>;
};

type RefocusRegionProps = {
  children: ReactNode;
  onFocusLost: () => void;
};

export function characterNoteCreateTarget(context: NoteCharacterContext): NoteFormTarget {
  switch (context.scope.kind) {
    case "book":
      return {
        character: context.character,
        entity: { book: context.scope.book, type: "book" },
        mode: "preselected",
      };
    case "global":
      return {
        character: { books: context.scope.books, character: context.character },
        entityType: "book",
        mode: "pick",
      };
    default:
      return assertNever(context.scope);
  }
}

export function CharacterNotesTab({
  characterTotal,
  context,
  contextControl,
  onShowAllBooks,
  scope,
  unfilteredTotal,
}: CharacterNotesTabProps) {
  const t = useTranslations("notes.characterTab");
  const tArchive = useTranslations("notes.archive");
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const scopeKey = scopeKeyOf(scope);
  const [renderedScopeKey, setRenderedScopeKey] = useState(scopeKey);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const query = useCharacterNotesTabQuery(scope);
  const notes = useNotesArchiveList(query.listParams);
  const hasUnreadSave = useUnreadNoteSave(notes);
  const rereadNotes = useRereadNotes();
  const facets = useNotesFacets("books", query.datasetParams);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  if (renderedScopeKey !== scopeKey) {
    setRenderedScopeKey(scopeKey);
    setCreateOpen(false);
  }

  const hasCriteria = query.hasActiveFilters;
  const isGlobalScope = scope.kind === "global";
  const scopeEvidence = countEvidence(unfilteredTotal ?? undefined);
  const otherBooksEvidence = countEvidence(characterTotal ?? undefined);
  const listContent = notesArchiveContentState({
    base: isGlobalScope ? scopeEvidence : otherBooksEvidence,
    context: isGlobalScope ? undefined : scopeEvidence,
    criteria: { hasFilters: query.hasFiltersBesidesSearch, hasSearch: query.hasActiveSearch },
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });
  const { activity, base } = listContent.content;
  const showsAllBooks =
    base.kind === "empty" &&
    base.reason === "contextual" &&
    otherBooksEvidence === "present" &&
    onShowAllBooks !== null;
  const emptyCopy = useCharacterNotesEmptyCopy({ scopeKind: scope.kind, showsAllBooks });
  const chrome = characterNotesChrome({
    hasCriteria,
    hasKnownContent: unfilteredTotal !== null && unfilteredTotal > 0,
    isPending: notes.isPending,
    listState: listContent.state,
  });

  function focusHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function showAllBooks() {
    focusHeading();
    onShowAllBooks?.();
  }

  function loadMoreNotes() {
    if (activity.canLoadMore) void notes.fetchNextPage();
  }

  function clearAll() {
    query.clearAll();
    setSearchResetKey((key) => key + 1);
  }

  function clearSearch() {
    query.setSearch("");
    setSearchResetKey((key) => key + 1);
  }

  function renderToolbar(toolbar: CharacterNotesToolbar) {
    switch (toolbar) {
      case "shown":
        return (
          <RefocusRegion onFocusLost={focusHeading}>
            <NotesArchiveToolbar
              draftScopeKey={filterDraftScopeKeyOf(scope)}
              facets={facets}
              onClearAll={clearAll}
              query={query}
              results={notesArchiveResults({
                baseTotal: unfilteredTotal,
                content: listContent.content,
                hasCriteria,
                list: notes,
              })}
              searchResetKey={searchResetKey}
              variant="detail"
            />
          </RefocusRegion>
        );
      case "skeleton":
        return (
          <CollectionToolbarSkeleton
            filters
            quickFilters={NOTES_ARCHIVE.quickFilters.length}
            results
            search
            sort
            variant="detail"
          />
        );
      default:
        return assertNever(toolbar);
    }
  }

  const archive = (
    <NotesArchiveContent
      autoLoad={activity.canLoadMore}
      characterContext={{
        characterId: context.character.id,
        onLeave: focusHeading,
        showsBook: scope.kind !== "book",
      }}
      emptyCopy={emptyCopy}
      onAddNote={showAllBooks}
      onClearFilters={clearAll}
      onClearSearch={clearSearch}
      onLoadMore={loadMoreNotes}
      onRetry={withRetryFocus(() => void notes.refetch())}
      retryButtonRef={retryButtonRef}
      state={listContent.state}
      view={query.state.view}
    />
  );

  return (
    <section aria-labelledby="character-notes-heading" className="flex flex-col gap-4">
      <DetailSectionHeader
        actions={
          <Button onClick={() => setCreateOpen(true)} ref={addButtonRef} size="card">
            <UiIcon name="plus" size={16} />
            {tArchive("addNote")}
          </Button>
        }
        id="character-notes-heading"
        ref={headingRef}
        title={t("title")}
      />

      {contextControl}

      <Fragment key={scopeKey}>
        {chrome.kind === "tools" ? renderToolbar(chrome.toolbar) : null}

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

        {chrome.kind === "headingOnly" ? (
          <RefocusRegion onFocusLost={focusHeading}>{archive}</RefocusRegion>
        ) : (
          archive
        )}

        <NoteFormDialog
          fallbackFocusRef={headingRef}
          onOpenChange={setCreateOpen}
          open={isCreateOpen}
          returnFocusRef={addButtonRef}
          target={characterNoteCreateTarget(context)}
        />
      </Fragment>
    </section>
  );
}

function filterDraftScopeKeyOf(scope: CharacterNotesTabScope): string {
  switch (scope.kind) {
    case "book":
      return `${scope.characterId}:book:${scope.bookId}`;
    case "global":
      return `${scope.characterId}:global`;
    case "subset":
      return `${scope.characterId}:subset:${[...scope.bookIds].sort().join(",")}`;
    default:
      return assertNever(scope);
  }
}

function RefocusRegion({ children, onFocusLost }: RefocusRegionProps) {
  const containerRef = useRefocusWhenRemoved<HTMLDivElement>(onFocusLost);

  return (
    <div className="flex flex-col" ref={containerRef}>
      {children}
    </div>
  );
}

function scopeKeyOf(scope: CharacterNotesTabScope): string {
  return scope.kind === "book"
    ? `${scope.characterId}:${scope.bookId}`
    : `${scope.characterId}:manyBooks`;
}
