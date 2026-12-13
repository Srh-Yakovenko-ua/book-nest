import type { CharacterExploreSummaryView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { CharacterExploreSummaryQuery } from "./character-explore-state";
import type { CharacterRailScope } from "./character-rail-scope";

import { bookExploreStateOf, scopedExploreStateOf } from "./character-explore-state";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
} from "./characters.fixtures";

const WISH_SUMMARY = makeCharacterBookExploreSummary({ bookId: "book-1", factsCount: 2 });
const SWORD_SUMMARY = makeCharacterBookExploreSummary({ bookId: "book-2", factsCount: 5 });
const SUMMARY: CharacterExploreSummaryView = {
  books: [WISH_SUMMARY, SWORD_SUMMARY],
  characterId: "char-1",
};
const SUMMARY_WITHOUT_SWORD: CharacterExploreSummaryView = {
  books: [WISH_SUMMARY],
  characterId: "char-1",
};

const GLOBAL: CharacterRailScope = { kind: "global" };
const SWORD: CharacterRailScope = {
  appearance: makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" }),
    bookId: "book-2",
  }),
  kind: "book",
};

function queryWith(
  overrides: Partial<CharacterExploreSummaryQuery> = {},
): CharacterExploreSummaryQuery {
  return {
    data: undefined,
    isError: false,
    isFetching: false,
    refetch: vi.fn<CharacterExploreSummaryQuery["refetch"]>(),
    ...overrides,
  };
}

function retry(state: ReturnType<typeof bookExploreStateOf>) {
  if (state.kind === "error") state.onRetry();
}

describe("bookExploreStateOf", () => {
  it("is ready with the summary of the asked book", () => {
    expect(bookExploreStateOf({ bookId: "book-2", query: queryWith({ data: SUMMARY }) })).toEqual({
      kind: "ready",
      value: SWORD_SUMMARY,
    });
  });

  it.each([
    { isFetching: true, name: "during the first request" },
    { isFetching: false, name: "before a paused first request starts" },
  ])("is pending $name", ({ isFetching }) => {
    expect(bookExploreStateOf({ bookId: "book-2", query: queryWith({ isFetching }) })).toEqual({
      kind: "pending",
    });
  });

  it("is an error once the first request fails", () => {
    const query = queryWith({ isError: true });

    expect(bookExploreStateOf({ bookId: "book-2", query }).kind).toBe("error");
  });

  it("asks for the summary again on retry", () => {
    const query = queryWith({ isError: true });

    retry(bookExploreStateOf({ bookId: "book-2", query }));

    expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  it("waits for a book missing from the summary while a fresh summary is on its way", () => {
    const query = queryWith({ data: SUMMARY_WITHOUT_SWORD, isFetching: true });

    expect(bookExploreStateOf({ bookId: "book-2", query })).toEqual({ kind: "pending" });
  });

  it("is an error for a book still missing from the settled summary", () => {
    const query = queryWith({ data: SUMMARY_WITHOUT_SWORD });

    expect(bookExploreStateOf({ bookId: "book-2", query }).kind).toBe("error");
  });

  it.each([
    { isError: true, isFetching: false, name: "a failed refetch" },
    { isError: false, isFetching: true, name: "a running refetch" },
  ])("keeps the cached book through $name", ({ isError, isFetching }) => {
    const query = queryWith({ data: SUMMARY, isError, isFetching });

    expect(bookExploreStateOf({ bookId: "book-2", query })).toEqual({
      kind: "ready",
      value: SWORD_SUMMARY,
    });
  });
});

describe("scopedExploreStateOf", () => {
  it("is ready with every book in the global scope", () => {
    expect(scopedExploreStateOf({ query: queryWith({ data: SUMMARY }), scope: GLOBAL })).toEqual({
      kind: "ready",
      value: [WISH_SUMMARY, SWORD_SUMMARY],
    });
  });

  it("is ready with the chosen book only in a book scope", () => {
    expect(scopedExploreStateOf({ query: queryWith({ data: SUMMARY }), scope: SWORD })).toEqual({
      kind: "ready",
      value: [SWORD_SUMMARY],
    });
  });

  it("is ready without books for a character in none of them", () => {
    const query = queryWith({ data: { books: [], characterId: "char-1" } });

    expect(scopedExploreStateOf({ query, scope: GLOBAL })).toEqual({ kind: "ready", value: [] });
  });

  it.each([
    { name: "the global scope", scope: GLOBAL },
    { name: "a book scope", scope: SWORD },
  ])("is pending until the summary has loaded in $name", ({ scope }) => {
    expect(scopedExploreStateOf({ query: queryWith({ isFetching: true }), scope })).toEqual({
      kind: "pending",
    });
  });

  it.each([
    { name: "the global scope", scope: GLOBAL },
    { name: "a book scope", scope: SWORD },
  ])("is an error once the summary has failed in $name", ({ scope }) => {
    expect(scopedExploreStateOf({ query: queryWith({ isError: true }), scope }).kind).toBe("error");
  });

  it("keeps every cached book in the global scope after a failed refetch", () => {
    const query = queryWith({ data: SUMMARY, isError: true });

    expect(scopedExploreStateOf({ query, scope: GLOBAL })).toEqual({
      kind: "ready",
      value: [WISH_SUMMARY, SWORD_SUMMARY],
    });
  });

  it("is an error for a chosen book missing from the settled summary", () => {
    const query = queryWith({ data: SUMMARY_WITHOUT_SWORD });

    expect(scopedExploreStateOf({ query, scope: SWORD }).kind).toBe("error");
  });
});
