"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";

import type {
  CharacterNotesToolbar,
  CharacterNotesToolbarCounter,
} from "../model/character-notes-chrome";
import type { NoteCharacterContext } from "../model/note-characters";
import type { CharacterNotesTabScope } from "../model/use-character-notes-tab-query";
import type { NoteFormTarget } from "./note-form-dialog";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useNotesFacets } from "../api/use-notes-facets";
import { characterNotesChrome } from "../model/character-notes-chrome";
import { impliedNoteBookOf, noteCharacterContextForBook } from "../model/note-characters";
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { useCharacterNotesTabQuery } from "../model/use-character-notes-tab-query";
import { CharacterNotesResultsStatus } from "./character-notes-results-status";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchiveToolbar, NotesArchiveToolbarSkeleton } from "./notes-archive-toolbar";

type CharacterNotesTabProps = {
  context: Nullable<NoteCharacterContext>;
  onOpenBooks: () => void;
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

export function CharacterNotesTab({ context, onOpenBooks }: CharacterNotesTabProps) {
  const t = useTranslations("notes.characterTab");

  if (context === null) {
    return (
      <section aria-labelledby="character-notes-heading" className="flex flex-col gap-4">
        <DetailSectionHeader id="character-notes-heading" title={t("title")} />
        <EmptyState
          onPrimary={onOpenBooks}
          state={{
            desc: t("noBooks.description"),
            illu: "empty-library",
            primary: { icon: "book", label: t("noBooks.action") },
            title: t("noBooks.title"),
          }}
        />
      </section>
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
  const tabScope = tabScopeOf(context);
  const query = useCharacterNotesTabQuery(tabScope);
  const createContext = noteCharacterContextForBook({
    bookId: onlyIdOf(query.state.book),
    context,
  });
  const notes = useNotesArchiveList(query.listParams);
  const facets = useNotesFacets("books", query.datasetParams);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  const listState = notesArchiveListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    hidesSpoilersByCharacter: hidesSpoilersByCharacter(query.listParams),
    list: notes,
  });
  const totalCount = notes.data?.pages[0]?.totalCount ?? 0;
  const chrome = characterNotesChrome({
    hasCriteria: query.hasActiveSearch || query.hasActiveFilters,
    isPending: notes.isPending,
    listState,
    totalCount,
  });

  function focusHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function counterLabel(counter: CharacterNotesToolbarCounter): Nullable<string> {
    switch (counter.kind) {
      case "none":
        return null;
      case "results":
        return tArchive("counter", { shown: counter.shown, total: counter.total });
      case "updating":
        return tCommon("updating");
      default:
        return assertNever(counter);
    }
  }

  function renderToolbar(toolbar: CharacterNotesToolbar) {
    switch (toolbar.kind) {
      case "hidden":
        return null;
      case "shown":
        return (
          <RefocusRegion onFocusLost={focusHeading}>
            <NotesArchiveToolbar
              counter={counterLabel(toolbar.counter)}
              facets={facets.data}
              facetsPending={facets.isPending}
              query={query}
            />
          </RefocusRegion>
        );
      case "skeleton":
        return <NotesArchiveToolbarSkeleton />;
      default:
        return assertNever(toolbar);
    }
  }

  const archive = (
    <NotesArchiveContent
      addButtonRef={addButtonRef}
      characterContext={{
        characterId: context.character.id,
        onLeave: focusHeading,
        showsBook: tabScope.kind === "global",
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
  );

  return (
    <section aria-labelledby="character-notes-heading" className="flex flex-col gap-4">
      <DetailSectionHeader
        actions={
          chrome.kind === "tools" ? (
            <Button onClick={() => setCreateOpen(true)} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {tArchive("addNote")}
            </Button>
          ) : null
        }
        description={
          chrome.kind === "tools" && chrome.count !== null
            ? t("count", { count: chrome.count })
            : null
        }
        id="character-notes-heading"
        ref={headingRef}
        title={t("title")}
      />

      <CharacterNotesResultsStatus state={listState} totalCount={totalCount} />

      {chrome.kind === "tools" ? renderToolbar(chrome.toolbar) : null}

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
        target={characterNoteCreateTarget(createContext)}
      />
    </section>
  );
}

function onlyIdOf(ids: readonly string[]): Nullable<string> {
  const [onlyId, ...otherIds] = ids;
  return onlyId !== undefined && otherIds.length === 0 ? onlyId : null;
}

function RefocusRegion({ children, onFocusLost }: RefocusRegionProps) {
  const containerRef = useRefocusWhenRemoved<HTMLDivElement>(onFocusLost);

  return (
    <div className="flex flex-col" ref={containerRef}>
      {children}
    </div>
  );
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
