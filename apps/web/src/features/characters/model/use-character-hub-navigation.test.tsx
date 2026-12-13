import type { BookCharacterView } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { makeBookCharacterView, makeCharacterAppearanceBook } from "./characters.fixtures";
import { useCharacterHubNavigation } from "./use-character-hub-navigation";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type HubNavigation = ReturnType<typeof useCharacterHubNavigation>;

type HubTransition = {
  expected: UrlParams;
  name: string;
  run: (navigation: HubNavigation) => void;
  start: UrlParams;
};

type UrlParams = Record<string, string>;

const SWORD = appearanceIn("book-2", "Меч призначення");
const WISH = appearanceIn("book-1", "Останнє бажання");

const HUB_APPEARANCES: readonly BookCharacterView[] = [
  WISH,
  SWORD,
  ...Array.from({ length: 14 }, (_, index) =>
    appearanceIn(`book-${index + 3}`, `Книга ${index + 3}`),
  ),
];

const FACTS = {
  criteria: { q: "меч" },
  scope: { factBookId: "book-1" },
} as const;

const NOTES = {
  criteria: {
    noteCategory: "plot",
    noteCharacter: "5d7c2b1a-8e4f-4a3b-9c6d-1e2f3a4b5c6d",
    noteCustomCategory: "Легенди",
    noteFilter: "pinned",
    noteHasChapter: "true",
    noteHasPage: "false",
    noteQ: "вовк",
  },
  layout: { noteSort: "oldest", noteView: "grid" },
  scope: { noteBook: "book-1" },
} as const;

const RELATIONSHIPS = {
  criteria: {
    relBook: "book-1",
    relCanon: "true",
    relCat: "conflict",
    relQ: "Цірі",
    relStatus: "ended",
    relType: "enemy_of",
  },
  layout: { relSort: "newest" },
  scope: { relContext: "book-1" },
} as const;

const TAB_PARAMS = {
  books: { bookId: "book-1", impressions: "with" },
  facts: { ...FACTS.criteria, ...FACTS.scope },
  notes: { ...NOTES.criteria, ...NOTES.layout, ...NOTES.scope },
  relationships: {
    ...RELATIONSHIPS.criteria,
    ...RELATIONSHIPS.layout,
    ...RELATIONSHIPS.scope,
  },
} as const;

const SCOPED_TABS_PARAMS: UrlParams = {
  ...TAB_PARAMS.facts,
  ...TAB_PARAMS.notes,
  ...TAB_PARAMS.relationships,
};

const ON_BOOKS_TAB: UrlParams = { ...SCOPED_TABS_PARAMS, ...TAB_PARAMS.books, tab: "books" };

function appearanceIn(bookId: string, title: string): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id: bookId, title }),
    bookId,
    id: `appearance-${bookId}`,
  });
}

function hubAt(start: UrlParams) {
  const events: UrlUpdateEvent[] = [];
  const { rerender, result } = renderHook(
    ({ appearances }: { appearances: readonly BookCharacterView[] }) =>
      useCharacterHubNavigation(appearances),
    {
      initialProps: { appearances: HUB_APPEARANCES },
      wrapper: withNuqsTestingAdapter({
        hasMemory: true,
        onUrlUpdate: (event) => events.push(event),
        searchParams: start,
      }),
    },
  );

  async function navigate<Outcome>(run: (navigation: HubNavigation) => Outcome): Promise<Outcome> {
    return act(async () => {
      const outcome = run(result.current);
      await new Promise((resolve) => setTimeout(resolve, 20));
      return outcome;
    });
  }

  return {
    books: () => ({
      bookId: result.current.location.bookId,
      impressions: result.current.location.impressions,
      query: result.current.booksList.query,
    }),
    drop: (...bookIds: string[]) =>
      rerender({
        appearances: HUB_APPEARANCES.filter(({ bookId }) => !bookIds.includes(bookId)),
      }),
    historySteps: () => events.map((event) => event.options.history),
    navigate,
    url: () => Object.fromEntries(events.at(-1)?.searchParams ?? []),
  };
}

function without(params: UrlParams, keys: readonly string[]): UrlParams {
  return Object.fromEntries(Object.entries(params).filter(([key]) => !keys.includes(key)));
}

describe("useCharacterHubNavigation switchTab", () => {
  it.each([
    { expected: { ...SCOPED_TABS_PARAMS, tab: "facts" }, tab: "facts" },
    { expected: { ...SCOPED_TABS_PARAMS, tab: "notes" }, tab: "notes" },
    { expected: SCOPED_TABS_PARAMS, tab: "overview" },
    { expected: { ...SCOPED_TABS_PARAMS, tab: "relationships" }, tab: "relationships" },
  ] as const)(
    "drops only the books tab params when the reader leaves Books for $tab",
    async ({ expected, tab }) => {
      const hub = hubAt(ON_BOOKS_TAB);

      await hub.navigate((navigation) => navigation.switchTab(tab));

      expect(hub.url()).toEqual(expected);
      expect(hub.historySteps()).toEqual(["replace"]);
    },
  );

  it("restores the open book and the impressions filter on the way back to Books", async () => {
    const hub = hubAt(ON_BOOKS_TAB);

    await hub.navigate((navigation) => navigation.switchTab("facts"));
    await hub.navigate((navigation) => navigation.switchTab("notes"));
    await hub.navigate((navigation) => navigation.switchTab("books"));

    expect(hub.url()).toEqual(ON_BOOKS_TAB);
    expect(hub.historySteps()).toEqual(["replace", "replace", "replace"]);
  });

  it("does not restore a book the character no longer belongs to", async () => {
    const hub = hubAt({ bookId: "book-1", tab: "books" });

    await hub.navigate((navigation) => navigation.switchTab("facts"));
    hub.drop("book-1");
    await hub.navigate((navigation) => navigation.switchTab("books"));

    expect(hub.url()).toEqual({ tab: "books" });
  });
});

describe("useCharacterHubNavigation transitions that add a history step", () => {
  it.each<HubTransition>([
    {
      expected: { ...SCOPED_TABS_PARAMS, tab: "books" },
      name: "openAll shows every book without the open book or the impressions filter",
      run: (navigation) => navigation.openAll("books"),
      start: ON_BOOKS_TAB,
    },
    {
      expected: { ...TAB_PARAMS.notes, ...TAB_PARAMS.relationships, tab: "facts" },
      name: "openAll shows the facts of every book without a search",
      run: (navigation) => navigation.openAll("facts"),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.relationships,
        ...NOTES.layout,
        tab: "notes",
      },
      name: "openAll shows the notes of every book without criteria and keeps their layout",
      run: (navigation) => navigation.openAll("notes"),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        tab: "relationships",
      },
      name: "openAll shows every relationship without criteria and keeps the sort",
      run: (navigation) => navigation.openAll("relationships"),
      start: ON_BOOKS_TAB,
    },
    {
      expected: { ...ON_BOOKS_TAB, bookId: "book-2" },
      name: "openBook opens the book and keeps the impressions filter",
      run: (navigation) => navigation.openBook("book-2"),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.notes,
        ...TAB_PARAMS.relationships,
        factBookId: "book-2",
        tab: "facts",
      },
      name: "openBookContent opens the facts of the book without a search",
      run: (navigation) => navigation.openBookContent({ bookId: "book-2", tab: "facts" }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.relationships,
        ...NOTES.layout,
        noteBook: "book-2",
        tab: "notes",
      },
      name: "openBookContent opens the notes of the book without criteria",
      run: (navigation) => navigation.openBookContent({ bookId: "book-2", tab: "notes" }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        relContext: "book-2",
        tab: "relationships",
      },
      name: "openBookContent opens the relationships of the book without criteria",
      run: (navigation) => navigation.openBookContent({ bookId: "book-2", tab: "relationships" }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        relCat: "family",
        relContext: "book-2",
        tab: "relationships",
      },
      name: "openRelationshipCategory leaves only the category inside the given book",
      run: (navigation) =>
        navigation.openRelationshipCategory({ bookId: "book-2", category: "family" }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        relCat: "family",
        tab: "relationships",
      },
      name: "openRelationshipCategory leaves only the category across every book",
      run: (navigation) =>
        navigation.openRelationshipCategory({ bookId: null, category: "family" }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        relContext: "book-2",
        tab: "relationships",
      },
      name: "openRelationshipCategory without a category sets no category",
      run: (navigation) =>
        navigation.openRelationshipCategory({ bookId: "book-2", category: null }),
      start: ON_BOOKS_TAB,
    },
    {
      expected: {
        ...TAB_PARAMS.notes,
        ...TAB_PARAMS.relationships,
        factBookId: "book-2",
        tab: "facts",
      },
      name: "selectContextBook changes the book of the facts and clears their search",
      run: (navigation) => navigation.selectContextBook({ bookId: "book-2", tab: "facts" }),
      start: { ...SCOPED_TABS_PARAMS, tab: "facts" },
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.relationships,
        ...NOTES.layout,
        noteBook: "book-2",
        tab: "notes",
      },
      name: "selectContextBook changes the book of the notes and clears their criteria",
      run: (navigation) => navigation.selectContextBook({ bookId: "book-2", tab: "notes" }),
      start: { ...SCOPED_TABS_PARAMS, tab: "notes" },
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.notes,
        ...RELATIONSHIPS.layout,
        relContext: "book-2",
        tab: "relationships",
      },
      name: "selectContextBook changes the book of the relationships and clears their criteria",
      run: (navigation) => navigation.selectContextBook({ bookId: "book-2", tab: "relationships" }),
      start: { ...SCOPED_TABS_PARAMS, tab: "relationships" },
    },
    {
      expected: {
        ...TAB_PARAMS.facts,
        ...TAB_PARAMS.relationships,
        ...NOTES.layout,
        tab: "notes",
      },
      name: "selectContextBook returns the notes to every book",
      run: (navigation) => navigation.selectContextBook({ bookId: null, tab: "notes" }),
      start: { ...SCOPED_TABS_PARAMS, tab: "notes" },
    },
    {
      expected: { tab: "facts" },
      name: "openAll clears the search of the facts that are already open",
      run: (navigation) => navigation.openAll("facts"),
      start: { ...FACTS.criteria, tab: "facts" },
    },
    {
      expected: { tab: "notes" },
      name: "openAll clears the criteria of the notes that are already open",
      run: (navigation) => navigation.openAll("notes"),
      start: { ...NOTES.criteria, tab: "notes" },
    },
    {
      expected: { tab: "relationships" },
      name: "openAll clears the criteria of the relationships that are already open",
      run: (navigation) => navigation.openAll("relationships"),
      start: { ...RELATIONSHIPS.criteria, tab: "relationships" },
    },
  ])("$name", async ({ expected, run, start }) => {
    const hub = hubAt(start);

    await hub.navigate(run);

    expect(hub.url()).toEqual(expected);
    expect(hub.historySteps()).toEqual(["push"]);
  });
});

describe("useCharacterHubNavigation transitions to the target that is already open", () => {
  it.each<Pick<HubTransition, "name" | "run">>([
    { name: "openAll books", run: (navigation) => navigation.openAll("books") },
    { name: "openAll facts", run: (navigation) => navigation.openAll("facts") },
    { name: "openAll notes", run: (navigation) => navigation.openAll("notes") },
    { name: "openAll relationships", run: (navigation) => navigation.openAll("relationships") },
    { name: "openBook", run: (navigation) => navigation.openBook("book-2") },
    {
      name: "openBookContent",
      run: (navigation) => navigation.openBookContent({ bookId: "book-2", tab: "notes" }),
    },
    { name: "openImpressions", run: (navigation) => navigation.openImpressions() },
    {
      name: "openRelationshipCategory",
      run: (navigation) =>
        navigation.openRelationshipCategory({ bookId: "book-2", category: "family" }),
    },
  ])("adds no second history step when $name is repeated", async ({ run }) => {
    const hub = hubAt(ON_BOOKS_TAB);
    await hub.navigate(run);
    const openedUrl = hub.url();

    await hub.navigate(run);

    expect(hub.url()).toEqual(openedUrl);
    expect(hub.historySteps()).toEqual(["push", "replace"]);
  });
});

describe("useCharacterHubNavigation recoverContext", () => {
  it.each([
    { dropped: ["factBookId"], tab: "facts" },
    { dropped: ["noteBook"], tab: "notes" },
    { dropped: ["relBook", "relContext"], tab: "relationships" },
  ] as const)("drops only $dropped on the $tab tab", async ({ dropped, tab }) => {
    const start = { ...SCOPED_TABS_PARAMS, tab };
    const hub = hubAt(start);

    await hub.navigate((navigation) => navigation.recoverContext(tab));

    expect(hub.url()).toEqual(without(start, dropped));
    expect(hub.historySteps()).toEqual(["replace"]);
  });
});

describe("useCharacterHubNavigation books list view", () => {
  it("reads a legacy impressions=true link as the books with impressions", () => {
    const hub = hubAt({ impressions: "true", tab: "books" });

    expect(hub.books().impressions).toBe("with");
  });

  it("starts a fresh list of every book when openAll leaves a filtered book", async () => {
    const hub = hubAt({ bookId: "book-1", impressions: "without", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("меч"));

    await hub.navigate((navigation) => navigation.openAll("books"));

    expect(hub.books()).toEqual({ bookId: null, impressions: "all", query: "" });
  });

  it("opens the list of books with impressions without the previous search", async () => {
    const hub = hubAt({ bookId: "book-1", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("меч"));

    await hub.navigate((navigation) => navigation.openImpressions());

    expect(hub.books()).toEqual({ bookId: null, impressions: "with", query: "" });
  });

  it("returns from a book to the list with the same search and impressions filter", async () => {
    const hub = hubAt({ bookId: "book-1", impressions: "with", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("бажання"));

    await hub.navigate((navigation) => navigation.returnToBooksList());

    expect(hub.books()).toEqual({ bookId: null, impressions: "with", query: "бажання" });
  });

  it.each<{ expected: string; name: string; start: UrlParams }>([
    { expected: "restored", name: "from an open book", start: { bookId: "book-1", tab: "books" } },
    { expected: "fresh", name: "from a list with nothing to restore", start: { tab: "books" } },
  ])("reports the list as $expected when the reader returns $name", async ({ expected, start }) => {
    const hub = hubAt(start);

    const returned = await hub.navigate((navigation) => navigation.returnToBooksList());

    expect(returned).toBe(expected);
  });

  it("brings back the open book, the filter and the search after another tab", async () => {
    const hub = hubAt({ bookId: "book-2", impressions: "with", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("меч"));
    await hub.navigate((navigation) => navigation.switchTab("facts"));

    await hub.navigate((navigation) => navigation.switchTab("books"));

    expect(hub.books()).toEqual({ bookId: "book-2", impressions: "with", query: "меч" });
  });

  it("keeps the filter and the search but drops a book the character left while away", async () => {
    const hub = hubAt({ bookId: "book-2", impressions: "with", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("меч"));
    await hub.navigate((navigation) => navigation.switchTab("facts"));
    hub.drop("book-2");

    await hub.navigate((navigation) => navigation.switchTab("books"));

    expect(hub.books()).toEqual({ bookId: null, impressions: "with", query: "меч" });
  });

  it("keeps the filter but clears the search once the books left while away fall below fifteen", async () => {
    const hub = hubAt({ bookId: "book-2", impressions: "with", tab: "books" });
    await hub.navigate((navigation) => navigation.booksList.onQueryChange("меч"));
    await hub.navigate((navigation) => navigation.switchTab("facts"));
    hub.drop("book-2", "book-3");

    await hub.navigate((navigation) => navigation.switchTab("books"));

    expect(hub.books()).toEqual({ bookId: null, impressions: "with", query: "" });
  });
});
