import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { act, renderHook, waitFor } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { CharacterNotesTabScope } from "./use-character-notes-tab-query";

import {
  useCharacterNotesTabQuery,
  useCharacterNotesTabReset,
} from "./use-character-notes-tab-query";

const CHARACTER_ID = "0b0f9a8e-3c1d-4d6e-9f2a-7b8c9d0e1f2a";
const OTHER_CHARACTER_ID = "5d7c2b1a-8e4f-4a3b-9c6d-1e2f3a4b5c6d";

const BOOK_IDS = {
  first: "6f1c1d4e-2b1a-4c3d-9e8f-0a1b2c3d4e5f",
  second: "7a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d",
} as const;

const SCOPES = {
  book: { bookId: BOOK_IDS.first, characterId: CHARACTER_ID, kind: "book" },
  global: { characterId: CHARACTER_ID, kind: "global" },
  subset: {
    bookIds: [BOOK_IDS.first, BOOK_IDS.second],
    characterId: CHARACTER_ID,
    kind: "subset",
  },
} as const satisfies Record<CharacterNotesTabScope["kind"], CharacterNotesTabScope>;

const ALL_CRITERIA = new URLSearchParams({
  noteCategory: "plot",
  noteCharacter: OTHER_CHARACTER_ID,
  noteCustomCategory: "Lore",
  noteFilter: "pinned",
  noteHasChapter: "true",
  noteHasPage: "false",
  noteQ: "dune",
}).toString();

const KEPT_PARAMS = {
  noteBook: BOOK_IDS.first,
  noteSort: "oldest",
  tab: "notes",
} as const;

function renderWithUrl<Result>(useHook: () => Result, searchParams: string) {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const { result } = renderHook(useHook, {
    wrapper: withNuqsTestingAdapter({ hasMemory: true, onUrlUpdate, searchParams }),
  });
  return {
    lastParams: () => Object.fromEntries(onUrlUpdate.mock.lastCall?.[0].searchParams ?? []),
    onUrlUpdate,
    result,
  };
}

describe("useCharacterNotesTabQuery", () => {
  it.each<{ expected: Record<string, unknown>; scope: CharacterNotesTabScope }>([
    {
      expected: { contextBookId: BOOK_IDS.first, contextCharacterId: CHARACTER_ID },
      scope: SCOPES.book,
    },
    { expected: { contextCharacterId: CHARACTER_ID }, scope: SCOPES.global },
    {
      expected: {
        book: [BOOK_IDS.first, BOOK_IDS.second],
        contextCharacterId: CHARACTER_ID,
      },
      scope: SCOPES.subset,
    },
  ])("describes the same $scope.kind scope to the list and the facets", ({ expected, scope }) => {
    const { result } = renderWithUrl(
      () => useCharacterNotesTabQuery(scope),
      `?noteBook=${BOOK_IDS.second}`,
    );

    expect(result.current.datasetParams).toEqual(expected);
    expect(result.current.listParams).toEqual({
      ...expected,
      filter: "all",
      pageSize: 20,
      scope: "books",
      sort: scope.kind === "book" ? "page" : "newest",
    });
  });

  it.each<CharacterNotesTabScope>([SCOPES.book, SCOPES.global, SCOPES.subset])(
    "does not count the $kind book context as a criterion",
    (scope) => {
      const { result } = renderWithUrl(() => useCharacterNotesTabQuery(scope), "");

      expect(result.current.hasActiveFilters).toBe(false);
      expect(result.current.hasFiltersBesidesSearch).toBe(false);
      expect(result.current.activeFilters).toEqual([]);
    },
  );

  it("lists the notes as a list and offers no view switch, even from an old grid link", () => {
    const { onUrlUpdate, result } = renderWithUrl(
      () => useCharacterNotesTabQuery(SCOPES.book),
      "?noteView=grid",
    );

    expect(result.current.state.view).toBe("list");
    expect(result.current.config.hasViewSwitch).toBe(false);
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });

  it("tells a search apart from the other filters", () => {
    const { result } = renderWithUrl(() => useCharacterNotesTabQuery(SCOPES.book), "?noteQ=dune");

    expect(result.current.hasActiveSearch).toBe(true);
    expect(result.current.hasActiveFilters).toBe(true);
    expect(result.current.hasFiltersBesidesSearch).toBe(false);
  });

  it.each([SCOPES.global, SCOPES.subset])(
    "reads a stored page sort as newest in a $kind scope and does not offer it",
    (scope) => {
      const { onUrlUpdate, result } = renderWithUrl(
        () => useCharacterNotesTabQuery(scope),
        "?noteSort=page",
      );

      expect(result.current.state.sort).toBe("newest");
      expect(result.current.config.sortOptions).not.toContain("page");
      expect(onUrlUpdate).not.toHaveBeenCalled();
    },
  );

  it("stores only a sort that differs from the default of the scope", async () => {
    const { lastParams, onUrlUpdate, result } = renderWithUrl(
      () => useCharacterNotesTabQuery(SCOPES.book),
      "?tab=notes",
    );

    act(() => result.current.setSort("newest"));
    await waitFor(() => expect(lastParams()).toEqual({ noteSort: "newest", tab: "notes" }));

    act(() => result.current.setSort("page"));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));
    expect(lastParams()).toEqual({ tab: "notes" });
    expect(result.current.state.sort).toBe("page");
  });
});

describe("useCharacterNotesTabReset", () => {
  it("clears every criterion and keeps the book and the sort", async () => {
    const { lastParams, onUrlUpdate, result } = renderWithUrl(
      useCharacterNotesTabReset,
      `?${ALL_CRITERIA}&${new URLSearchParams(KEPT_PARAMS).toString()}`,
    );

    act(() => result.current());

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastParams()).toEqual(KEPT_PARAMS);
  });

  it("keeps several chosen books as the local context", async () => {
    const severalBooks = { ...KEPT_PARAMS, noteBook: `${BOOK_IDS.first},${BOOK_IDS.second}` };
    const { lastParams, onUrlUpdate, result } = renderWithUrl(
      useCharacterNotesTabReset,
      `?${ALL_CRITERIA}&${new URLSearchParams(severalBooks).toString()}`,
    );

    act(() => result.current());

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastParams()).toEqual(severalBooks);
  });
});
