"use client";

import type { BookCharacterView, Nullable, RelationshipCategory } from "@app/shared";

import { useState } from "react";

import { useRelationshipListNavigation } from "@/features/character-relationships";
import { useCharacterNotesTabReset } from "@/features/notes";
import { assertNever } from "@/lib/assert-never";
import { historyStepFor, type QueryStatePatch } from "@/lib/history-step";

import type { CharacterBooksFocus, CharacterBooksImpressionFilter } from "./character-books-tab";
import type { CharacterDetailsTab, CharacterScopedTab } from "./character-routes";

import { createCharacterBooksListMemory } from "./character-books-list-memory";
import {
  CHARACTER_BOOKS_LIST,
  resolveCharacterBooksTabView,
  showsCharacterBooksSearch,
} from "./character-books-tab";
import { characterDetailsParsers } from "./character-details-query";
import { useCharacterHubLocation } from "./use-character-details-query";

type BooksListReturn = "fresh" | "restored";

type BooksTabView = {
  bookId: Nullable<string>;
  impressions: CharacterBooksImpressionFilter;
};

const BOOKS_TAB_VIEWS = {
  closed: { bookId: null, impressions: null },
  impressions: { bookId: null, impressions: "with" },
  initial: { bookId: null, impressions: CHARACTER_BOOKS_LIST.noFilters.impressions },
} as const satisfies Record<string, QueryStatePatch<typeof characterDetailsParsers>>;

export function useCharacterHubNavigation(appearances: readonly BookCharacterView[]) {
  const [location, setLocation] = useCharacterHubLocation();
  const relationshipList = useRelationshipListNavigation();
  const resetNotesCriteria = useCharacterNotesTabReset();
  const [lastBooksView, setLastBooksView] = useState<BooksTabView>(BOOKS_TAB_VIEWS.initial);
  const [booksQuery, setBooksQuery] = useState<string>(CHARACTER_BOOKS_LIST.noFilters.query);
  const [booksListMemory] = useState(createCharacterBooksListMemory);
  const { bookId, impressions, tab } = location;

  if (
    tab === "books" &&
    (lastBooksView.bookId !== bookId || lastBooksView.impressions !== impressions)
  ) {
    setLastBooksView({ bookId, impressions });
  }

  if (
    !showsCharacterBooksSearch(appearances) &&
    booksQuery !== CHARACTER_BOOKS_LIST.noFilters.query
  ) {
    setBooksQuery(CHARACTER_BOOKS_LIST.noFilters.query);
  }

  function restoredBooksView(): BooksTabView {
    const isStillLinked = appearances.some((entry) => entry.bookId === lastBooksView.bookId);
    return { ...lastBooksView, bookId: isStillLinked ? lastBooksView.bookId : null };
  }

  function switchTab(next: CharacterDetailsTab) {
    if (next !== "books") booksListMemory.remember();
    const booksView = next === "books" ? restoredBooksView() : BOOKS_TAB_VIEWS.closed;
    void setLocation({ ...booksView, tab: next });
  }

  function openLocation(patch: QueryStatePatch<typeof characterDetailsParsers>) {
    if (patch.tab !== "books") booksListMemory.remember();
    const history = historyStepFor({ parsers: characterDetailsParsers, patch, state: location });
    void setLocation(patch, { history });
  }

  function openBooksTab(view: BooksTabView) {
    openLocation({ ...view, tab: "books" });
  }

  function startBooksView(view: BooksTabView) {
    setBooksQuery(CHARACTER_BOOKS_LIST.noFilters.query);
    booksListMemory.forget();
    openBooksTab(view);
  }

  function openBook(openedBookId: string) {
    booksListMemory.remember();
    openBooksTab({ bookId: openedBookId, impressions: lastBooksView.impressions });
  }

  function returnToBooksList(): BooksListReturn {
    const leftView = resolveCharacterBooksTabView({
      appearances,
      selectedBookId: restoredBooksView().bookId,
    });
    const leftBookId = leftView.kind === "detail" ? leftView.appearance.bookId : null;
    const listReturn: BooksListReturn =
      leftBookId !== null || booksListMemory.hasPosition() ? "restored" : "fresh";
    booksListMemory.requestFocus(booksListFocusOf({ leftBookId, listReturn }));
    openBooksTab({ bookId: null, impressions: lastBooksView.impressions });
    return listReturn;
  }

  function openRelationshipCategory({
    bookId: contextBookId,
    category,
  }: {
    bookId: Nullable<string>;
    category: Nullable<RelationshipCategory>;
  }) {
    relationshipList.resetCriteriaToCategory(category);
    openLocation({ ...BOOKS_TAB_VIEWS.closed, relContext: contextBookId, tab: "relationships" });
  }

  function selectContextBook({
    bookId: contextBookId,
    tab: target,
  }: {
    bookId: Nullable<string>;
    tab: CharacterScopedTab;
  }) {
    switch (target) {
      case "facts":
        openLocation({
          ...BOOKS_TAB_VIEWS.closed,
          factBookId: contextBookId,
          q: null,
          tab: target,
        });
        return;
      case "notes":
        resetNotesCriteria();
        openLocation({
          ...BOOKS_TAB_VIEWS.closed,
          noteBook: contextBookId === null ? null : [contextBookId],
          tab: target,
        });
        return;
      case "relationships":
        openRelationshipCategory({ bookId: contextBookId, category: null });
        return;
      default:
        assertNever(target);
    }
  }

  function openAll(target: "books" | CharacterScopedTab) {
    if (target === "books") {
      startBooksView(BOOKS_TAB_VIEWS.initial);
      return;
    }
    selectContextBook({ bookId: null, tab: target });
  }

  function recoverContext(target: CharacterScopedTab) {
    switch (target) {
      case "facts":
        void setLocation({ factBookId: null });
        return;
      case "notes":
        void setLocation({ noteBook: null });
        return;
      case "relationships":
        relationshipList.clearBookFilter();
        void setLocation({ relContext: null });
        return;
      default:
        assertNever(target);
    }
  }

  return {
    booksList: { memory: booksListMemory, onQueryChange: setBooksQuery, query: booksQuery },
    clearNoteBookSubset: () => void setLocation({ noteBook: null }),
    location,
    openAll,
    openBook,
    openBookContent: (content: { bookId: string; tab: CharacterScopedTab }) =>
      selectContextBook(content),
    openImpressions: () => startBooksView(BOOKS_TAB_VIEWS.impressions),
    openRelationshipCategory,
    recoverContext,
    relationshipBookFilterId: relationshipList.bookFilterId,
    returnToBooksList,
    selectContextBook,
    switchTab,
  };
}

function booksListFocusOf({
  leftBookId,
  listReturn,
}: {
  leftBookId: Nullable<string>;
  listReturn: BooksListReturn;
}): Nullable<CharacterBooksFocus> {
  if (leftBookId !== null) return { bookId: leftBookId, kind: "row" };
  return listReturn === "restored" ? { kind: "list" } : null;
}
