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
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { useCharacterNotesTabQuery } from "../model/use-character-notes-tab-query";
import { CharacterNotesResultsStatus } from "./character-notes-results-status";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchiveToolbar, NotesArchiveToolbarSkeleton } from "./notes-archive-toolbar";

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

export function CharacterNotesTab({ context }: { context: Nullable<NoteCharacterContext> }) {
  const t = useTranslations("notes.characterTab");

  if (context === null) {
    return (
      <EmptyState
        state={{
          desc: t("noBooks.description"),
          illu: "empty-library",
          title: t("noBooks.title"),
        }}
      />
    );
  }

  return <CharacterNotesList context={context} key={scopeKeyOf(context)} />;
}

function CharacterNotesList({ context }: { context: NoteCharacterContext }) {
  const t = useTranslations("notes.characterTab");
  const tArchive = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const query = useCharacterNotesTabQuery(tabScopeOf(context));
  const notes = useNotesArchiveList(query.listParams);
  const facets = useNotesFacets("books", query.datasetParams);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  const listState = notesArchiveListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });

  function focusHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function counter(): Nullable<string> {
    if (listState.kind !== "ready") return null;
    if (listState.isRefreshing) return tCommon("updating");
    const total = notes.data?.pages[0]?.totalCount ?? listState.notes.length;
    return tArchive("counter", { shown: listState.notes.length, total });
  }

  return (
    <section aria-labelledby="character-notes-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          className="font-heading text-xl font-semibold text-ink outline-none"
          id="character-notes-heading"
          ref={headingRef}
          tabIndex={-1}
        >
          {t("title")}
        </h2>
        <Button onClick={() => setCreateOpen(true)} ref={addButtonRef}>
          <UiIcon name="plus" size={16} />
          {tArchive("addNote")}
        </Button>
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
          showsBook: context.scope.kind === "global",
        }}
        emptyCopy={{
          library: {
            desc: t("empty.description"),
            illu: "empty-notes",
            primary: { icon: "plus", label: tArchive("addNote") },
            title: t("empty.title"),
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
        onOpenChange={setCreateOpen}
        open={isCreateOpen}
        returnFocusRef={addButtonRef}
        target={characterNoteCreateTarget(context)}
      />
    </section>
  );
}

function scopeKeyOf(context: NoteCharacterContext): string {
  return context.scope.kind === "book"
    ? `${context.character.id}:${context.scope.book.id}`
    : `${context.character.id}:global`;
}

function tabScopeOf(context: NoteCharacterContext): CharacterNotesTabScope {
  return context.scope.kind === "book"
    ? { bookId: context.scope.book.id, characterId: context.character.id, kind: "book" }
    : { characterId: context.character.id, kind: "global" };
}
