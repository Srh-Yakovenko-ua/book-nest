"use client";

import type { BookCharacterView, Nullable, RelationshipCategory } from "@app/shared";

import { useState } from "react";

import { useRelationshipListNavigation } from "@/features/character-relationships";
import { useCharacterNotesTabReset } from "@/features/notes";
import { assertNever } from "@/lib/assert-never";
import { historyStepFor, type QueryStatePatch } from "@/lib/history-step";

import type { CharacterDetailsTab, CharacterScopedTab } from "./character-routes";

import { characterDetailsParsers } from "./character-details-query";
import { useCharacterHubLocation } from "./use-character-details-query";

type BooksTabView = {
  bookId: Nullable<string>;
  impressions: boolean;
};

const BOOKS_TAB_VIEWS = {
  closed: { bookId: null, impressions: null },
  initial: { bookId: null, impressions: false },
} as const;

export function useCharacterHubNavigation(appearances: readonly BookCharacterView[]) {
  const [location, setLocation] = useCharacterHubLocation();
  const relationshipList = useRelationshipListNavigation();
  const resetNotesCriteria = useCharacterNotesTabReset();
  const [lastBooksView, setLastBooksView] = useState<BooksTabView>(BOOKS_TAB_VIEWS.initial);
  const { bookId, impressions, tab } = location;

  if (
    tab === "books" &&
    (lastBooksView.bookId !== bookId || lastBooksView.impressions !== impressions)
  ) {
    setLastBooksView({ bookId, impressions });
  }

  function restoredBooksView(): BooksTabView {
    const isStillLinked = appearances.some((entry) => entry.bookId === lastBooksView.bookId);
    return { ...lastBooksView, bookId: isStillLinked ? lastBooksView.bookId : null };
  }

  function switchTab(next: CharacterDetailsTab) {
    const booksView = next === "books" ? restoredBooksView() : BOOKS_TAB_VIEWS.closed;
    void setLocation({ ...booksView, tab: next });
  }

  function openLocation(patch: QueryStatePatch<typeof characterDetailsParsers>) {
    const history = historyStepFor({ parsers: characterDetailsParsers, patch, state: location });
    void setLocation(patch, { history });
  }

  function openBooksTab(view: BooksTabView) {
    openLocation({ ...view, tab: "books" });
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
      openBooksTab(BOOKS_TAB_VIEWS.initial);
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
    clearNoteBookSubset: () => void setLocation({ noteBook: null }),
    location,
    openAll,
    openBook: (openedBookId: string) => openBooksTab({ bookId: openedBookId, impressions: false }),
    openBookContent: (content: { bookId: string; tab: CharacterScopedTab }) =>
      selectContextBook(content),
    openImpressions: () => openBooksTab({ bookId: null, impressions: true }),
    openRelationshipCategory,
    recoverContext,
    relationshipBookFilterId: relationshipList.bookFilterId,
    selectContextBook,
    switchTab,
  };
}
