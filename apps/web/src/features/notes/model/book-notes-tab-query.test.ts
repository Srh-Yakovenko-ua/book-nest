import type { inferParserType } from "nuqs/server";

import { createLoader, createSerializer } from "nuqs/server";
import { describe, expect, it } from "vitest";

import {
  BOOK_NOTES_TAB_CONFIG,
  BOOK_NOTES_TAB_PARSERS,
  BOOK_NOTES_TAB_RESET,
  BOOK_NOTES_TAB_URL_KEYS,
  bookNotesFixedScope,
  toBookNotesArchiveState,
  toBookNotesDatasetParams,
  toBookNotesListParams,
  toBookNotesTabSort,
  toBookNotesUrlPatch,
} from "./book-notes-tab-query";

const BOOK_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OTHER_BOOK_ID = "fe9470b2-f67a-4c37-8356-dd6a4b108182";
const AUTHOR_ID = "76fba97e-174b-491c-9974-5a17be1a0ddc";
const CHARACTER_ID = "5074b65f-83e5-4886-89de-cd9d50605d52";

const DEFAULT_URL_STATE: inferParserType<typeof BOOK_NOTES_TAB_PARSERS> = {
  category: [],
  character: [],
  customCategory: [],
  filter: "all",
  q: "",
  sort: "page",
};

const DEFAULT_LIST_PARAMS = {
  book: [BOOK_ID],
  contextBookId: BOOK_ID,
  filter: "all",
  pageSize: 20,
  scope: "books",
  searchIn: "notes",
  sort: "page",
};

const loadBookNotesTab = createLoader(BOOK_NOTES_TAB_PARSERS, { urlKeys: BOOK_NOTES_TAB_URL_KEYS });
const serializeBookNotesTab = createSerializer(BOOK_NOTES_TAB_PARSERS, {
  urlKeys: BOOK_NOTES_TAB_URL_KEYS,
});

function archiveStateFrom(search: string) {
  return toBookNotesArchiveState(urlStateFrom(search));
}

function urlStateFrom(search: string) {
  return loadBookNotesTab(new URLSearchParams(search));
}

describe("book notes tab URL state", () => {
  it("falls back to the defaults for an empty URL", () => {
    expect(urlStateFrom("")).toEqual(DEFAULT_URL_STATE);
  });

  it("reads every criterion from its note key", () => {
    expect(
      urlStateFrom(
        `noteQ=dune&noteFilter=pinned&noteSort=oldest&noteCategory=plot,question&noteCustomCategory=Lore&noteCharacter=${CHARACTER_ID}`,
      ),
    ).toEqual({
      category: ["plot", "question"],
      character: [CHARACTER_ID],
      customCategory: ["Lore"],
      filter: "pinned",
      q: "dune",
      sort: "oldest",
    });
  });

  it("ignores the global archive keys", () => {
    expect(
      urlStateFrom(
        `q=dune&filter=pinned&sort=oldest&category=plot&customCategory=Lore&character=${CHARACTER_ID}`,
      ),
    ).toEqual(DEFAULT_URL_STATE);
  });

  it("offers exactly the five book sorts", () => {
    expect(BOOK_NOTES_TAB_CONFIG.sortOptions).toEqual([
      "page",
      "newest",
      "oldest",
      "recently_updated",
      "pinned_first",
    ]);
  });

  it.each(["page", "newest", "oldest", "recently_updated", "pinned_first"])(
    "reads the %s sort from the URL",
    (sort) => {
      expect(urlStateFrom(`noteSort=${sort}`).sort).toBe(sort);
    },
  );

  it.each(["title", "author", "random"])("falls back to page for the %s sort", (sort) => {
    expect(urlStateFrom(`noteSort=${sort}`).sort).toBe("page");
  });

  it.each([
    ["oldest", "oldest"],
    ["pinned_first", "pinned_first"],
    ["title", "page"],
    ["random", "page"],
  ])("narrows the %s sort to %s", (value, sort) => {
    expect(toBookNotesTabSort(value)).toBe(sort);
  });

  it("drops an unknown filter, category and character instead of failing", () => {
    expect(
      urlStateFrom(
        `noteFilter=everything&noteCategory=plot,nonsense&noteCharacter=paul,${CHARACTER_ID}`,
      ),
    ).toMatchObject({
      category: ["plot"],
      character: [CHARACTER_ID],
      filter: "all",
    });
  });

  it("keeps defaults out of the URL", () => {
    expect(serializeBookNotesTab(DEFAULT_URL_STATE)).toBe("");
  });

  it("writes each criterion under its note key", () => {
    const written = new URLSearchParams(
      serializeBookNotesTab({ category: ["plot"], filter: "pinned", q: "dune", sort: "oldest" }),
    );

    expect(Object.fromEntries(written)).toEqual({
      noteCategory: "plot",
      noteFilter: "pinned",
      noteQ: "dune",
      noteSort: "oldest",
    });
  });
});

describe("book notes tab search", () => {
  it.each([
    ["a", undefined],
    ["7", "7"],
    ["ab", "ab"],
    ["  dune  ", "dune"],
  ])("commits %j as %j", (noteQ, committed) => {
    const state = archiveStateFrom(new URLSearchParams({ noteQ }).toString());

    expect(toBookNotesListParams(BOOK_ID, state).search).toBe(committed);
  });
});

describe("book notes tab params", () => {
  it("scopes the default list to the book with notes-only search", () => {
    expect(toBookNotesListParams(BOOK_ID, archiveStateFrom(""))).toEqual(DEFAULT_LIST_PARAMS);
  });

  it("carries the committed criteria into the list params", () => {
    const state = archiveStateFrom(
      `noteQ=dune&noteFilter=favorite&noteSort=newest&noteCategory=plot&noteCustomCategory=Lore&noteCharacter=${CHARACTER_ID}`,
    );

    expect(toBookNotesListParams(BOOK_ID, state)).toEqual({
      book: [BOOK_ID],
      category: ["plot"],
      character: [CHARACTER_ID],
      contextBookId: BOOK_ID,
      customCategory: ["Lore"],
      filter: "favorite",
      pageSize: 20,
      scope: "books",
      search: "dune",
      searchIn: "notes",
      sort: "newest",
    });
  });

  it("leaves the quick filter, sort and paging out of the dataset params", () => {
    const state = archiveStateFrom(
      `noteQ=dune&noteFilter=favorite&noteSort=newest&noteCategory=plot&noteCustomCategory=Lore&noteCharacter=${CHARACTER_ID}`,
    );

    expect(toBookNotesDatasetParams(BOOK_ID, state)).toEqual({
      book: [BOOK_ID],
      category: ["plot"],
      character: [CHARACTER_ID],
      contextBookId: BOOK_ID,
      customCategory: ["Lore"],
      search: "dune",
      searchIn: "notes",
    });
  });

  it("keeps the list on the tab book when the state names another book", () => {
    const state = { ...archiveStateFrom(""), book: [OTHER_BOOK_ID] };

    expect(toBookNotesListParams(BOOK_ID, state)).toEqual(DEFAULT_LIST_PARAMS);
  });

  it("ignores the archive dimensions the tab does not offer", () => {
    const state = {
      ...archiveStateFrom(""),
      author: [AUTHOR_ID],
      hasChapter: false,
      hasPage: true,
    };

    expect(toBookNotesListParams(BOOK_ID, state)).toEqual(DEFAULT_LIST_PARAMS);
  });

  it("fixes the scope to the book with notes-only search", () => {
    expect(bookNotesFixedScope(BOOK_ID)).toEqual({
      book: [BOOK_ID],
      contextBookId: BOOK_ID,
      searchIn: "notes",
    });
  });
});

describe("book notes tab URL patch", () => {
  it("keeps only the criteria the tab stores in the URL", () => {
    expect(
      toBookNotesUrlPatch({
        author: [AUTHOR_ID],
        book: [OTHER_BOOK_ID],
        category: ["plot"],
        character: [CHARACTER_ID],
        customCategory: ["Lore"],
        filter: "pinned",
        hasChapter: true,
        hasPage: false,
        q: "dune",
        view: "grid",
      }),
    ).toEqual({
      category: ["plot"],
      character: [CHARACTER_ID],
      customCategory: ["Lore"],
      filter: "pinned",
      q: "dune",
    });
  });

  it("passes a cleared criterion through as null", () => {
    expect(toBookNotesUrlPatch({ book: null, q: null, view: null })).toEqual({ q: null });
  });
});

describe("book notes tab reset", () => {
  it("leaves the tab, character search, search and sort keys in the URL when clearing the filters", () => {
    const url = new URLSearchParams(
      "tab=notes&characterSearch=paul&noteQ=dune&noteFilter=pinned&noteSort=oldest&noteCategory=plot",
    );

    const cleared = new URLSearchParams(serializeBookNotesTab(url, BOOK_NOTES_TAB_RESET.filters));

    expect([...cleared.keys()]).toEqual(["tab", "characterSearch", "noteQ", "noteSort"]);
  });
});
