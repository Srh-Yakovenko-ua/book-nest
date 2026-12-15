"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useRef, useState } from "react";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { DetailSectionHeader } from "@/components/detail-section-header";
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
import type { NotesArchiveListState } from "../model/notes-archive-list-state";
import type { CharacterNotesTabScope } from "../model/use-character-notes-tab-query";
import type { NoteFormTarget } from "./note-form-dialog";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { useNotesFacets } from "../api/use-notes-facets";
import { characterNotesChrome } from "../model/character-notes-chrome";
import { noteBookTitlesOf } from "../model/note-characters";
import { hidesSpoilersByCharacter, notesArchiveListState } from "../model/notes-archive-list-state";
import { useCharacterNotesEmptyCopy } from "../model/use-character-notes-empty-copy";
import { useCharacterNotesTabQuery } from "../model/use-character-notes-tab-query";
import { CharacterNotesResultsStatus } from "./character-notes-results-status";
import { NoteFormDialog } from "./note-form-dialog";
import { NotesArchiveContent } from "./notes-archive-content";
import { NotesArchiveToolbar, NotesArchiveToolbarSkeleton } from "./notes-archive-toolbar";

type CharacterNotesTabProps = {
  context: NoteCharacterContext;
  contextControl: ReactNode;
  onClearBookSubset: () => void;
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
  context,
  contextControl,
  onClearBookSubset,
  scope,
  unfilteredTotal,
}: CharacterNotesTabProps) {
  const t = useTranslations("notes.characterTab");
  const tArchive = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const scopeKey = scopeKeyOf(scope);
  const [renderedScopeKey, setRenderedScopeKey] = useState(scopeKey);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const query = useCharacterNotesTabQuery(scope);
  const emptyCopy = useCharacterNotesEmptyCopy({
    hasFiltersBesidesSearch: query.hasFiltersBesidesSearch,
    scopeKind: scope.kind,
  });
  const notes = useNotesArchiveList(query.listParams);
  const facets = useNotesFacets("books", query.datasetParams);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  if (renderedScopeKey !== scopeKey) {
    setRenderedScopeKey(scopeKey);
    setCreateOpen(false);
  }

  const totalCount = notes.data?.pages[0]?.totalCount ?? 0;
  const isScopeEmpty = unfilteredTotal === 0 && totalCount === 0;
  const hasCriteria = query.hasActiveFilters && !isScopeEmpty;
  const listState: NotesArchiveListState =
    isScopeEmpty && notes.isPending
      ? { kind: "empty", reason: "library" }
      : notesArchiveListState({
          hasActiveFilters: hasCriteria,
          hasActiveSearch: hasCriteria && query.hasActiveSearch,
          hidesSpoilersByCharacter: hasCriteria && hidesSpoilersByCharacter(query.listParams),
          list: notes,
        });
  const chrome = characterNotesChrome({
    hasCriteria,
    hasKnownContent: unfilteredTotal !== null && unfilteredTotal > 0,
    isPending: notes.isPending,
    listState,
    totalCount,
  });

  function focusHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function clearCriteria() {
    query.clearAll();
    if (scope.kind === "subset") onClearBookSubset();
  }

  function clearSearchCriteria() {
    if (query.hasFiltersBesidesSearch) clearCriteria();
    else query.setSearch("");
  }

  function bookSubsetChips(): ActiveFilterChip[] {
    if (scope.kind !== "subset") return [];
    const count = scope.bookIds.length;
    const titles = noteBookTitlesOf({ bookIds: scope.bookIds, context });
    return [
      {
        key: "bookSubset",
        label:
          titles.length === 0
            ? t("selectedBooks.label", { count })
            : t("selectedBooks.withTitles", { count, titles: titles.join(", ") }),
        onRemove: onClearBookSubset,
      },
    ];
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
              draftScopeKey={filterDraftScopeKeyOf(scope)}
              externalChips={bookSubsetChips()}
              facets={facets}
              query={query}
            />
          </RefocusRegion>
        );
      case "skeleton":
        return <NotesArchiveToolbarSkeleton hasViewSwitch={query.config.hasViewSwitch} />;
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
        showsBook: scope.kind !== "book",
      }}
      emptyCopy={emptyCopy}
      onAddNote={() => setCreateOpen(true)}
      onClearFilters={clearCriteria}
      onClearSearch={clearSearchCriteria}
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

      {contextControl}

      <CharacterNotesResultsStatus
        emptyCopy={emptyCopy}
        state={listState}
        totalCount={totalCount}
      />

      <Fragment key={scopeKey}>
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
