import type { CharacterExploreSummaryView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterNotesBookContext } from "./character-book-context";
import type { CharacterScopedTab } from "./character-routes";

import { bookContentTotalOf, unfilteredTotalOf } from "./character-content-total";
import { CHARACTER_SCOPED_TABS } from "./character-routes";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeRelationshipCategoryCounts,
} from "./characters.fixtures";

const GLOBAL_TOTAL = 40;

const WISH = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-1", title: "Останнє бажання" }),
  bookId: "book-1",
});
const SWORD = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" }),
  bookId: "book-2",
  id: "book-char-2",
});

const SWORD_SUMMARY = makeCharacterBookExploreSummary({
  bookId: "book-2",
  factsCount: 3,
  notesCount: 5,
  relationships: {
    categoryCounts: makeRelationshipCategoryCounts({ family: 6, social: 2 }),
    relatedCharacterCount: 4,
    relationshipCount: 7,
  },
});
const SUMMARY: CharacterExploreSummaryView = {
  books: [
    makeCharacterBookExploreSummary({ bookId: "book-1", factsCount: 21, notesCount: 22 }),
    SWORD_SUMMARY,
  ],
  characterId: "char-1",
};

function totalsPerTab({
  context,
  globalTotal = GLOBAL_TOTAL,
  summary = SUMMARY,
}: {
  context: CharacterNotesBookContext;
  globalTotal?: Nullable<number>;
  summary?: CharacterExploreSummaryView;
}): Nullable<number>[] {
  return CHARACTER_SCOPED_TABS.map((tab) =>
    unfilteredTotalOf({ context, globalTotal, summary, tab }),
  );
}

describe("bookContentTotalOf", () => {
  it.each<{ expected: number; tab: CharacterScopedTab }>([
    { expected: 3, tab: "facts" },
    { expected: 5, tab: "notes" },
    { expected: 7, tab: "relationships" },
  ])("counts the $tab of the book", ({ expected, tab }) => {
    expect(bookContentTotalOf({ book: SWORD_SUMMARY, tab })).toBe(expected);
  });
});

describe("unfilteredTotalOf", () => {
  it.each<{ expected: number; tab: CharacterScopedTab }>([
    { expected: 3, tab: "facts" },
    { expected: 5, tab: "notes" },
    { expected: 7, tab: "relationships" },
  ])("takes the $tab of the chosen book over the global total", ({ expected, tab }) => {
    expect(
      unfilteredTotalOf({
        context: { appearance: SWORD, kind: "book" },
        globalTotal: GLOBAL_TOTAL,
        summary: SUMMARY,
        tab,
      }),
    ).toBe(expected);
  });

  it("keeps a chosen book without content at zero", () => {
    expect(
      unfilteredTotalOf({
        context: { appearance: WISH, kind: "book" },
        globalTotal: GLOBAL_TOTAL,
        summary: SUMMARY,
        tab: "relationships",
      }),
    ).toBe(0);
  });

  it("takes the global total when no book is chosen", () => {
    expect(totalsPerTab({ context: { kind: "global" } })).toEqual([40, 40, 40]);
  });

  it("knows no global total until it has loaded", () => {
    expect(totalsPerTab({ context: { kind: "global" }, globalTotal: null })).toEqual([
      null,
      null,
      null,
    ]);
  });

  it.each<CharacterNotesBookContext>([
    { appearances: [WISH, SWORD], kind: "subset" },
    { kind: "unavailable" },
    { kind: "unlinked" },
  ])("knows no total for the $kind context", (context) => {
    expect(totalsPerTab({ context })).toEqual([null, null, null]);
  });

  it.each(CHARACTER_SCOPED_TABS)(
    "knows no %s total of the chosen book while the summary is missing",
    (tab) => {
      expect(
        unfilteredTotalOf({
          context: { appearance: SWORD, kind: "book" },
          globalTotal: GLOBAL_TOTAL,
          summary: undefined,
          tab,
        }),
      ).toBeNull();
    },
  );

  it("knows no total of a chosen book missing from the summary", () => {
    expect(
      totalsPerTab({
        context: { appearance: SWORD, kind: "book" },
        summary: { books: [], characterId: "char-1" },
      }),
    ).toEqual([null, null, null]);
  });
});
