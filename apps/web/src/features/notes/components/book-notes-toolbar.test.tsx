import "@testing-library/jest-dom/vitest";

import type { BookNotesFacetsView } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { useNotesArchiveList } from "../api/use-notes-archive-list";
import { BOOK_NOTES_TAB } from "../model/book-notes-tab-query";
import { notesResults } from "../model/notes-results";
import { useBookNotesTabQuery } from "../model/use-book-notes-tab-query";
import { BookNotesToolbar } from "./book-notes-toolbar";

const BOOK_ID = "book-1";

const CHARACTERS = [
  { id: "c0000000-0000-4000-8000-000000000001", name: "Пол Атрід" },
  { id: "c0000000-0000-4000-8000-000000000002", name: "Леді Джессіка" },
  { id: "c0000000-0000-4000-8000-000000000003", name: "Дункан Айдаго" },
  { id: "c0000000-0000-4000-8000-000000000004", name: "Стілгар" },
  { id: "c0000000-0000-4000-8000-000000000005", name: "Чані" },
] as const;

const [PAUL] = CHARACTERS;

const FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [
    { category: "plot", count: 4 },
    { category: "question", count: 2 },
  ],
  characters: CHARACTERS.map(({ id, name }) => ({ count: 1, id, name })),
  customCategories: [{ count: 1, value: "Лор" }],
  quickCounts: { all: 7, favorite: 2, no_spoiler: 5, pinned: 3, with_spoiler: 2 },
};

const COPY = {
  activeFilters: messages.common.filters.activeLabel,
  addNote: messages.notes.archive.addNote,
  apply: messages.common.filters.apply,
  categories: messages.notes.archive.advancedFilters.sections.category,
  category: messages.notes.categories,
  characterHint: messages.notes.archive.advancedFilters.fields.character.hint,
  characters: messages.notes.archive.advancedFilters.sections.character,
  clearAll: messages.common.filters.clearAll,
  clearDraft: messages.common.filters.reset,
  filters: messages.common.filters.trigger,
  filtersDescription: messages.notes.bookTab.filtersDescription,
  quick: messages.notes.archive.quickFilter,
  quickFilters: messages.notes.archive.toolbar.quickFilterLabel,
  search: messages.notes.bookTab.searchLabel,
  searchClear: messages.notes.archive.toolbar.searchClear,
  searchPlaceholder: messages.notes.bookTab.searchPlaceholder,
  sort: messages.notes.archive.sort,
  sortLabel: messages.common.collection.sort.label,
  view: messages.common.collection.view.label,
} as const;

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToFacets: () => Promise<Response>;

function BookToolbar() {
  const query = useBookNotesTabQuery(BOOK_ID);
  const notes = useNotesArchiveList(query.listParams);
  return (
    <BookNotesToolbar
      bookId={BOOK_ID}
      onClearAll={query.clearAll}
      query={query}
      results={notesResults({ baseTotal: null, hasCriteria: query.hasActiveFilters, list: notes })}
      searchResetKey={0}
    />
  );
}

function facetRequestCategories(): string[][] {
  return requestsTo("/api/notes/books/facets").map((url) => url.searchParams.getAll("category"));
}

function json(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );
}

function lastUrl(events: UrlUpdateEvent[]): URLSearchParams {
  const event = events.at(-1);
  if (event === undefined) throw new Error("no url update");
  return event.searchParams;
}

async function openFilters(trigger: string): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  return screen.findByRole("dialog", { name: messages.common.filters.title });
}

async function pickOption(sheet: HTMLElement, field: string, option: string) {
  await userEvent.click(within(sheet).getByRole("button", { name: startsWith(field) }));
  const listbox = await screen.findByRole("listbox", { name: field });
  await userEvent.click(await within(listbox).findByRole("option", { name: startsWith(option) }));
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("listbox", { name: field })).not.toBeInTheDocument(),
  );
}

function renderToolbar(search = "", queryClient = createTestQueryClient()) {
  const events: UrlUpdateEvent[] = [];
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={(event) => events.push(event)} searchParams={search}>
      <BookToolbar />
    </NuqsTestingAdapter>,
    { queryClient },
  );
  return { events };
}

function requestsTo(pathname: string): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname);
}

function startsWith(text: string): RegExp {
  return new RegExp(`^${text}`);
}

beforeEach(() => {
  respondToFacets = () => json(FACETS);

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === "/api/notes/books/facets") return respondToFacets();
    if (method === "GET" && url.pathname === "/api/notes/books") {
      return json({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 });
    }
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookNotesToolbar", () => {
  it("shows search, sort and filters without a title, view switch or add button", () => {
    renderToolbar();

    expect(screen.getByRole("textbox", { name: COPY.search })).toHaveAttribute(
      "placeholder",
      COPY.searchPlaceholder,
    );
    expect(screen.getByRole("combobox", { name: COPY.sortLabel })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COPY.filters })).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: COPY.view })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.addNote })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: startsWith(COPY.categories) }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: startsWith(COPY.characters) }),
    ).not.toBeInTheDocument();
  });

  it("shows the five quick filters with their server counts", async () => {
    renderToolbar();
    const chips = within(screen.getByRole("radiogroup", { name: COPY.quickFilters }));

    expect(await chips.findByRole("radio", { name: `${COPY.quick.pinned} 3` })).toBeInTheDocument();
    expect(chips.getAllByRole("radio")).toHaveLength(5);
    for (const name of [
      `${COPY.quick.all} 7`,
      `${COPY.quick.favorite} 2`,
      `${COPY.quick.no_spoiler} 5`,
      `${COPY.quick.with_spoiler} 2`,
    ]) {
      expect(chips.getByRole("radio", { name })).toBeInTheDocument();
    }
  });

  it("shows no quick filter counts while the facets load", () => {
    respondToFacets = () => new Promise<Response>(() => undefined);
    renderToolbar();
    const chips = within(screen.getByRole("radiogroup", { name: COPY.quickFilters }));

    expect(chips.getByRole("radio", { name: COPY.quick.all })).toBeInTheDocument();
    expect(chips.getByRole("radio", { name: COPY.quick.pinned })).toBeInTheDocument();
  });

  it("offers exactly the five book sorts", async () => {
    const { events } = renderToolbar();

    await userEvent.click(screen.getByRole("combobox", { name: COPY.sortLabel }));
    const options = await screen.findAllByRole("option");

    expect(options.map((option) => option.textContent)).toEqual([
      COPY.sort.page,
      COPY.sort.newest,
      COPY.sort.oldest,
      COPY.sort.recently_updated,
      COPY.sort.pinned_first,
    ]);
    await userEvent.click(screen.getByRole("option", { name: COPY.sort.newest }));

    await waitFor(() => expect(lastUrl(events).get("noteSort")).toBe("newest"));
  });

  it("counts the active filter groups, not their values, on the filters button", () => {
    const characterIds = CHARACTERS.map(({ id }) => id).join(",");
    renderToolbar(
      `?noteCategory=plot,question&noteCustomCategory=Лор&noteCharacter=${characterIds}`,
    );

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("counts only the applied advanced groups on the filters button, not the search or the quick filter", () => {
    renderToolbar("?noteQ=дракон&noteFilter=pinned&noteSort=newest&noteCategory=plot");

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("offers clear all beside the results when a search and a quick filter have no chips", async () => {
    const { events } = renderToolbar("?noteQ=дракон&noteFilter=pinned&noteSort=newest");
    expect(screen.queryByRole("group", { name: COPY.activeFilters })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: COPY.clearAll }));

    await waitFor(() => expect(lastUrl(events).get("noteQ")).toBeNull());
    expect(lastUrl(events).get("noteFilter")).toBeNull();
    expect(lastUrl(events).get("noteSort")).toBe("newest");
    expect(screen.getByRole("textbox", { name: COPY.search })).toHaveFocus();
  });

  it("offers no clear all for a search alone because the search field clears it", () => {
    renderToolbar("?noteQ=дракон");

    expect(screen.getByRole("button", { name: COPY.searchClear })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COPY.clearAll })).not.toBeInTheDocument();
  });

  it("offers no clear all for a quick filter alone because the all chip resets it", () => {
    renderToolbar("?noteFilter=pinned");

    expect(screen.queryByRole("button", { name: COPY.clearAll })).not.toBeInTheDocument();
  });

  it("keeps clear all inside the chips row when advanced filters are applied", () => {
    renderToolbar("?noteQ=дракон&noteFilter=pinned&noteCategory=plot");

    const active = within(screen.getByRole("group", { name: COPY.activeFilters }));
    expect(active.getByRole("button", { name: COPY.clearAll })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: COPY.clearAll })).toHaveLength(1);
  });

  it("opens the book filters with a category and a character section", async () => {
    renderToolbar();

    const sheet = await openFilters(COPY.filters);
    const fields = within(sheet);

    expect(sheet).toHaveAccessibleDescription(COPY.filtersDescription);
    expect(fields.getByRole("button", { name: startsWith(COPY.categories) })).toBeInTheDocument();
    expect(fields.getByRole("button", { name: startsWith(COPY.characters) })).toBeInTheDocument();
  });

  it("asks the facets for the draft criteria while the URL and the list stay put", async () => {
    const { events } = renderToolbar();
    await waitFor(() => expect(requestsTo("/api/notes/books")).toHaveLength(1));

    const sheet = await openFilters(COPY.filters);
    await pickOption(sheet, COPY.categories, COPY.category.plot);

    await waitFor(() =>
      expect(
        requestsTo("/api/notes/books/facets").map((url) => url.searchParams.getAll("category")),
      ).toContainEqual(["plot"]),
    );
    expect(events).toEqual([]);
    expect(requestsTo("/api/notes/books")).toHaveLength(1);
  });

  it("drops the draft on Escape without touching the URL or the list", async () => {
    const { events } = renderToolbar("?noteCategory=plot");
    await waitFor(() => expect(requestsTo("/api/notes/books")).toHaveLength(1));

    const sheet = await openFilters(translateFilters("triggerCount", { count: 1 }));
    await pickOption(sheet, COPY.categories, COPY.category.question);
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: messages.common.filters.title }),
      ).not.toBeInTheDocument(),
    );
    expect(events).toEqual([]);
    expect(requestsTo("/api/notes/books")).toHaveLength(1);
  });

  it("reopens the filters on the applied values after a dropped draft", async () => {
    renderToolbar("?noteCategory=plot");
    const draftSheet = await openFilters(translateFilters("triggerCount", { count: 1 }));
    await pickOption(draftSheet, COPY.categories, COPY.category.question);
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: messages.common.filters.title }),
      ).not.toBeInTheDocument(),
    );

    const sheet = await openFilters(translateFilters("triggerCount", { count: 1 }));
    const selected = within(within(sheet).getByRole("list", { name: COPY.categories }));

    expect(selected.getAllByRole("listitem")).toHaveLength(1);
    expect(selected.getByText(COPY.category.plot)).toBeInTheDocument();
  });

  it("clears only the category and character groups when a cleared draft is applied", async () => {
    const { events } = renderToolbar(
      `?noteQ=дракон&noteFilter=pinned&noteSort=newest&noteCategory=plot&noteCustomCategory=Лор&noteCharacter=${PAUL.id}`,
    );
    const sheet = await openFilters(translateFilters("triggerCount", { count: 2 }));

    await userEvent.click(within(sheet).getByRole("button", { name: COPY.clearDraft }));
    expect(events).toEqual([]);
    await userEvent.click(within(sheet).getByRole("button", { name: COPY.apply }));

    await waitFor(() => expect(events).toHaveLength(1));
    const url = lastUrl(events);
    expect(url.get("noteCategory")).toBeNull();
    expect(url.get("noteCustomCategory")).toBeNull();
    expect(url.get("noteCharacter")).toBeNull();
    expect(url.get("noteQ")).toBe("дракон");
    expect(url.get("noteFilter")).toBe("pinned");
    expect(url.get("noteSort")).toBe("newest");
  });

  it("writes the applied categories and characters to the URL in one update", async () => {
    const { events } = renderToolbar();
    const sheet = await openFilters(COPY.filters);

    await pickOption(sheet, COPY.categories, COPY.category.plot);
    await pickOption(sheet, COPY.categories, "Інше: Лор");
    await pickOption(sheet, COPY.characters, PAUL.name);
    await userEvent.click(within(sheet).getByRole("button", { name: COPY.apply }));

    await waitFor(() => expect(events).toHaveLength(1));
    expect(
      screen.queryByRole("dialog", { name: messages.common.filters.title }),
    ).not.toBeInTheDocument();
    expect(lastUrl(events).get("noteCategory")).toBe("plot");
    expect(lastUrl(events).get("noteCustomCategory")).toBe("Лор");
    expect(lastUrl(events).get("noteCharacter")).toBe(PAUL.id);
  });

  it("removes one category chip without touching the other criteria", async () => {
    const { events } = renderToolbar(
      "?noteQ=дракон&noteFilter=pinned&noteSort=newest&noteCategory=plot&noteCustomCategory=Лор",
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: translateFilters("removeFilter", { label: `Категорія: ${COPY.category.plot}` }),
      }),
    );

    await waitFor(() => expect(lastUrl(events).get("noteCategory")).toBeNull());
    expect(lastUrl(events).get("noteCustomCategory")).toBe("Лор");
    expect(lastUrl(events).get("noteQ")).toBe("дракон");
    expect(lastUrl(events).get("noteFilter")).toBe("pinned");
    expect(lastUrl(events).get("noteSort")).toBe("newest");
  });

  it("clears the search alone from the search field", async () => {
    const { events } = renderToolbar("?noteQ=дракон&noteFilter=pinned&noteCategory=plot");

    await userEvent.click(screen.getByRole("button", { name: COPY.searchClear }));

    await waitFor(() => expect(lastUrl(events).get("noteQ")).toBeNull());
    expect(lastUrl(events).get("noteFilter")).toBe("pinned");
    expect(lastUrl(events).get("noteCategory")).toBe("plot");
  });

  it("explains the spoiler rule once characters are applied", async () => {
    renderToolbar("?noteCategory=plot");
    expect(screen.queryByText(COPY.characterHint)).not.toBeInTheDocument();

    const sheet = await openFilters(translateFilters("triggerCount", { count: 1 }));
    await pickOption(sheet, COPY.characters, PAUL.name);
    await userEvent.click(within(sheet).getByRole("button", { name: COPY.apply }));

    expect(await screen.findByText(COPY.characterHint)).toBeInTheDocument();
  });

  it("names the selected categories, never their raw values, when the facets lack them", async () => {
    respondToFacets = () => json({ ...FACETS, categories: [], customCategories: [] });
    renderToolbar("?noteCategory=plot,question");
    await screen.findByRole("radio", { name: `${COPY.quick.pinned} 3` });

    const active = within(screen.getByRole("group", { name: COPY.activeFilters }));
    expect(active.getByText(`Категорія: ${COPY.category.plot}`)).toBeInTheDocument();

    const sheet = within(await openFilters(translateFilters("triggerCount", { count: 1 })));
    const selected = within(sheet.getByRole("list", { name: COPY.categories }));
    expect(selected.getByText(COPY.category.plot)).toBeInTheDocument();
    expect(selected.getByText(COPY.category.question)).toBeInTheDocument();

    await userEvent.click(sheet.getByRole("button", { name: startsWith(COPY.categories) }));
    const options = within(await screen.findByRole("listbox", { name: COPY.categories }));
    expect(
      options.getByRole("option", { name: startsWith(COPY.category.plot) }),
    ).toBeInTheDocument();
    expect(
      options.getByRole("option", { name: startsWith(COPY.category.question) }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/standard:/)).not.toBeInTheDocument();
  });

  it("closes on an unchanged Apply without writing to the URL", async () => {
    const { events } = renderToolbar("?noteCategory=plot");
    const sheet = await openFilters(translateFilters("triggerCount", { count: 1 }));

    await userEvent.click(within(sheet).getByRole("button", { name: COPY.apply }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: messages.common.filters.title }),
      ).not.toBeInTheDocument(),
    );
    expect(events).toEqual([]);
  });

  it("reuses the applied facets while the opened draft still matches them", async () => {
    renderToolbar("", createTestQueryClient({ staleTime: 30_000 }));
    await waitFor(() => expect(facetRequestCategories()).toEqual([[]]));

    const sheet = await openFilters(COPY.filters);
    await pickOption(sheet, COPY.categories, COPY.category.plot);

    await waitFor(() => expect(facetRequestCategories()).toEqual([[], ["plot"]]));
  });

  it("sends no draft facets request while the filters stay closed", async () => {
    renderToolbar("?noteCategory=plot");
    await userEvent.click(
      await screen.findByRole("button", {
        name: translateFilters("removeFilter", { label: `Категорія: ${COPY.category.plot}` }),
      }),
    );
    await userEvent.type(screen.getByRole("textbox", { name: COPY.search }), "дракон");
    await waitFor(() =>
      expect(
        requestsTo("/api/notes/books/facets").map((url) => url.searchParams.get("search")),
      ).toContain("дракон"),
    );

    await new Promise((resolve) => setTimeout(resolve, BOOK_NOTES_TAB.draftFacetsDebounceMs * 2));

    expect(
      requestsTo("/api/notes/books/facets")
        .filter((url) => url.searchParams.get("search") === "дракон")
        .map((url) => url.searchParams.getAll("category")),
    ).toEqual([[]]);
  });
});

describe("BookNotesToolbar page search", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("commits a single-digit page number 300 ms after it is typed", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { events } = renderToolbar("?tab=notes");

    await user.type(screen.getByRole("textbox", { name: COPY.search }), "7");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(events.some((event) => event.searchParams.has("noteQ"))).toBe(false);

    await act(() => vi.advanceTimersByTimeAsync(1));
    await waitFor(() => expect(lastUrl(events).get("noteQ")).toBe("7"));
    await waitFor(() =>
      expect(requestsTo("/api/notes/books").map((url) => url.searchParams.get("search"))).toContain(
        "7",
      ),
    );
  });
});
