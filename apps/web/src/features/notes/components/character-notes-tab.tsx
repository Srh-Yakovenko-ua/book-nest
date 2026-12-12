"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";

import type { NoteCharacterContext } from "../model/note-characters";
import type { CharacterNotesTabScope } from "../model/use-character-notes-tab-query";
import type { NoteFormTarget } from "./note-form-dialog";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useNotesFacets } from "../api/use-notes-facets";
import { useCharacterNoteCreatedFeedback } from "../hooks/use-character-note-created-feedback";
import { impliedNoteBookOf, noteCharacterContextForBook } from "../model/note-characters";
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { useCharacterNotesTabQuery } from "../model/use-character-notes-tab-query";
import { CharacterNotesResultsStatus } from "./character-notes-results-status";
import { CharacterNotesRevealDialog } from "./character-notes-reveal-dialog";
import { CharacterNotesVisibilityStatus } from "./character-notes-visibility-status";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchiveToolbar, NotesArchiveToolbarSkeleton } from "./notes-archive-toolbar";

type CharacterNotesReveal = {
  onSettled: () => void;
  requested: boolean;
};

type CharacterNotesTabProps = {
  context: Nullable<NoteCharacterContext>;
  onOpenBooks: () => void;
  reveal: CharacterNotesReveal;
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

export function CharacterNotesTab({ context, onOpenBooks, reveal }: CharacterNotesTabProps) {
  const t = useTranslations("notes.characterTab");

  if (context === null) {
    return (
      <EmptyState
        onPrimary={onOpenBooks}
        state={{
          desc: t("noBooks.description"),
          illu: "empty-library",
          primary: { icon: "book", label: t("noBooks.action") },
          title: t("noBooks.title"),
        }}
      />
    );
  }

  return <CharacterNotesList context={context} key={scopeKeyOf(context)} reveal={reveal} />;
}

function CharacterNotesList({
  context,
  reveal,
}: {
  context: NoteCharacterContext;
  reveal: CharacterNotesReveal;
}) {
  const t = useTranslations("notes.characterTab");
  const tArchive = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const visibilityToggleRef = useRef<Nullable<HTMLButtonElement>>(null);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [isRevealOpen, setRevealOpen] = useState(reveal.requested);
  const [explicitSelection, setExplicitSelection] = useState<Nullable<string>>(null);
  const tabScope = tabScopeOf(context);
  const query = useCharacterNotesTabQuery({ explicitSelection, scope: tabScope });
  const [previousSelection, setPreviousSelection] = useState(query.bookSelection);
  if (previousSelection !== query.bookSelection) {
    setPreviousSelection(query.bookSelection);
    setExplicitSelection(null);
  }
  const isExplicit = query.policy === "explicit";
  const createContext = noteCharacterContextForBook({
    bookId: onlyIdOf(query.state.book),
    context,
  });
  const selectedBook = impliedNoteBookOf(createContext);
  const notes = useNotesArchiveList(query.listParams);
  const facets = useNotesFacets("books", query.datasetParams);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  function showHiddenNote(bookId: string) {
    if (tabScope.kind === "global" && selectedBook?.id !== bookId) query.showBookNotes(bookId);
    setRevealOpen(true);
  }

  const announceCreated = useCharacterNoteCreatedFeedback({
    characterId: context.character.id,
    onShowHidden: isExplicit ? null : showHiddenNote,
  });

  const listState = notesArchiveListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });

  function focusHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function focusVisibilityToggle(event: Event) {
    const toggle = visibilityToggleRef.current;
    if (toggle === null || !toggle.isConnected) return;
    event.preventDefault();
    toggle.focus();
  }

  function settleReveal() {
    setRevealOpen(false);
    reveal.onSettled();
  }

  function confirmReveal() {
    setExplicitSelection(query.bookSelection);
    settleReveal();
  }

  function toggleVisibility() {
    if (isExplicit) {
      setExplicitSelection(null);
      return;
    }
    setRevealOpen(true);
  }

  function counter(): Nullable<string> {
    if (listState.kind !== "ready") return null;
    if (listState.isRefreshing) return tCommon("updating");
    const total = notes.data?.pages[0]?.totalCount ?? listState.notes.length;
    return tArchive("counter", { shown: listState.notes.length, total });
  }

  return (
    <section aria-labelledby="character-notes-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            className="font-heading text-xl font-semibold text-ink outline-none"
            id="character-notes-heading"
            ref={headingRef}
            tabIndex={-1}
          >
            {t("title")}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={toggleVisibility} ref={visibilityToggleRef} variant="outline">
              <UiIcon name={isExplicit ? "eye-off" : "eye"} size={16} />
              {isExplicit ? t("explicit.hide") : t("explicit.show")}
            </Button>
            <Button onClick={() => setCreateOpen(true)} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {tArchive("addNote")}
            </Button>
          </div>
        </div>
        {isExplicit ? (
          <CharacterNotesVisibilityStatus bookTitle={selectedBook?.title ?? null} />
        ) : null}
      </div>

      <CharacterNotesResultsStatus
        state={listState}
        totalCount={notes.data?.pages[0]?.totalCount ?? 0}
      />

      {notes.isPending ? (
        <NotesArchiveToolbarSkeleton />
      ) : (
        <NotesArchiveToolbar
          counter={counter()}
          facets={facets.data}
          facetsPending={facets.isPending}
          query={query}
        />
      )}

      <NotesArchiveContent
        characterContext={{
          characterId: context.character.id,
          onLeave: focusHeading,
          showsBook: tabScope.kind === "global",
        }}
        emptyCopy={{
          library: {
            desc: isExplicit ? t("empty.description") : t("emptySafe.description"),
            illu: "empty-notes",
            primary: { icon: "plus", label: tArchive("addNote") },
            title: isExplicit ? t("empty.title") : t("emptySafe.title"),
          },
        }}
        onAddNote={() => setCreateOpen(true)}
        onClearFilters={query.clearAll}
        onLoadMore={() => void notes.fetchNextPage()}
        onRetry={withRetryFocus(() => void notes.refetch())}
        retryButtonRef={retryButtonRef}
        state={listState}
        view={query.state.view}
      />

      <NoteFormDialog
        fallbackFocusRef={headingRef}
        onCreated={announceCreated}
        onOpenChange={setCreateOpen}
        open={isCreateOpen}
        returnFocusRef={addButtonRef}
        target={characterNoteCreateTarget(createContext)}
      />

      <CharacterNotesRevealDialog
        bookTitle={selectedBook?.title ?? null}
        onCancel={settleReveal}
        onCloseAutoFocus={focusVisibilityToggle}
        onConfirm={confirmReveal}
        open={isRevealOpen}
      />
    </section>
  );
}

function onlyIdOf(ids: readonly string[]): Nullable<string> {
  const [onlyId, ...otherIds] = ids;
  return onlyId !== undefined && otherIds.length === 0 ? onlyId : null;
}

function scopeKeyOf(context: NoteCharacterContext): string {
  const scope = tabScopeOf(context);
  return scope.kind === "book"
    ? `${scope.characterId}:${scope.bookId}`
    : `${scope.characterId}:global`;
}

function tabScopeOf(context: NoteCharacterContext): CharacterNotesTabScope {
  const impliedBook = impliedNoteBookOf(context);
  return impliedBook === null
    ? { characterId: context.character.id, kind: "global" }
    : { bookId: impliedBook.id, characterId: context.character.id, kind: "book" };
}
