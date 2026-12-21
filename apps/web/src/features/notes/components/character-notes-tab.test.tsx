import "@testing-library/jest-dom/vitest";

import type { BookNotesFacetsView, NoteCharacterView, NoteView, Nullable } from "@app/shared";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import type { NoteCharacterContext } from "../model/note-characters";
import type { CharacterNotesTabScope } from "../model/use-character-notes-tab-query";

import { makeBookNote } from "../model/notes.fixtures";
import { CharacterNotesTab } from "./character-notes-tab";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

type TabSetup = {
  characterTotal?: Nullable<number>;
  context?: NoteCharacterContext;
  onShowAllBooks?: Nullable<() => void>;
  onUrlUpdate?: OnUrlUpdateFunction;
  scope?: CharacterNotesTabScope;
  search?: string;
  unfilteredTotal?: Nullable<number>;
};

const BOOKS = {
  first: { author: null, cover: null, id: "6f1c1d4e-2b1a-4c3d-9e8f-0a1b2c3d4e5f", title: "Дюна" },
  second: {
    author: null,
    cover: null,
    id: "7a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d",
    title: "Месія Дюни",
  },
};

const CHARACTER = {
  avatarUrl: null,
  id: "0b0f9a8e-3c1d-4d6e-9f2a-7b8c9d0e1f2a",
  name: "Пол Атрейдес",
};

const CONTEXTS = {
  firstBook: { character: CHARACTER, scope: { book: BOOKS.first, kind: "book" } },
  manyBooks: {
    character: CHARACTER,
    scope: { books: [BOOKS.first, BOOKS.second], kind: "global" },
  },
} satisfies Record<string, NoteCharacterContext>;

const SCOPES = {
  bothBooks: {
    bookIds: [BOOKS.first.id, BOOKS.second.id],
    characterId: CHARACTER.id,
    kind: "subset",
  },
  firstBook: { bookId: BOOKS.first.id, characterId: CHARACTER.id, kind: "book" },
  global: { characterId: CHARACTER.id, kind: "global" },
} satisfies Record<string, CharacterNotesTabScope>;

const CONTEXT_CONTROL = "Вибір книги";

const copy = messages.notes;

const FILTERS = messages.common.filters;

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const QUICK_FILTERS = {
  all: new RegExp(`^${copy.archive.quickFilter.all}`, "u"),
  withSpoiler: new RegExp(`^${copy.archive.quickFilter.with_spoiler}`, "u"),
} as const;

const REMOVED_COPY = {
  banner: /далі за ваш прогрес/u,
  revealButton: /^Показати всі/u,
} as const;

const FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [],
  characters: [],
  customCategories: [],
  quickCounts: { all: 2, favorite: 0, no_spoiler: 1, pinned: 0, with_spoiler: 1 },
};

const LINKED_CHARACTERS = {
  chani: {
    avatar: null,
    characterId: "5d7c2b1a-8e4f-4a3b-9c6d-1e2f3a4b5c6d",
    displayName: null,
    name: "Чані",
    portrait: null,
  },
  paul: {
    avatar: null,
    characterId: CHARACTER.id,
    displayName: null,
    name: CHARACTER.name,
    portrait: null,
  },
} satisfies Record<string, NoteCharacterView>;

const SPOILER_TITLE = "Зрада Юе";

const NOTES = {
  created: makeBookNote({
    characters: [LINKED_CHARACTERS.paul],
    id: "note-3",
    text: "Голос змушує коритися.",
  }),
  plain: makeBookNote({
    characters: [LINKED_CHARACTERS.paul],
    id: "note-1",
    text: "Пол бачить пустелю уві сні.",
  }),
  spoiler: makeBookNote({
    characters: [LINKED_CHARACTERS.paul, LINKED_CHARACTERS.chani],
    id: "note-2",
    isSpoiler: true,
    text: "Юе відчиняє ворота Харконненам.",
    title: SPOILER_TITLE,
  }),
};

const PATHS = {
  bookDetails: `/api/books/${BOOKS.first.id}`,
  chapters: `/api/books/${BOOKS.first.id}/chapters`,
  create: `/api/books/${BOOKS.first.id}/notes`,
  facets: "/api/notes/books/facets",
  list: "/api/notes/books",
  plainNote: `/api/notes/${NOTES.plain.id}`,
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToList: (query: URLSearchParams) => Promise<Response>;
let storedNotes: NoteView[];

mockIntersectionObserver();

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function lastListRequest(): URLSearchParams {
  const request = notesRequests(PATHS.list).at(-1);
  if (request === undefined) throw new Error("no notes list request");
  return request;
}

function matchesCriteria(note: NoteView, query: URLSearchParams): boolean {
  if (query.get("filter") === "with_spoiler" && !note.isSpoiler) return false;
  if (query.get("filter") === "favorite" && !note.isFavorite) return false;
  return note.text.includes(query.get("search") ?? "");
}

function notesRequests(pathname: string): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname)
    .map((url) => url.searchParams);
}

function respondFromStoredNotes(query: URLSearchParams): Promise<Response> {
  const items = storedNotes.filter((note) => matchesCriteria(note, query));
  return json({ items, page: 1, pagesCount: 1, pageSize: 20, totalCount: items.length });
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = String(init?.method ?? "GET").toUpperCase();
  switch (`${method} ${url.pathname}`) {
    case `GET ${PATHS.bookDetails}`:
      return json(makeBookDetailsView({ id: BOOKS.first.id, pagesCount: 336 }));
    case `GET ${PATHS.chapters}`:
      return json({ chapters: [] });
    case `GET ${PATHS.facets}`:
      return json(FACETS);
    case `GET ${PATHS.list}`:
      return respondToList(url.searchParams);
    case `PATCH ${PATHS.plainNote}`:
      storedNotes = storedNotes.filter((note) => note.id !== NOTES.plain.id);
      return json({ ...NOTES.plain, characters: [] });
    case `POST ${PATHS.create}`:
      storedNotes = [...storedNotes, NOTES.created];
      return json(NOTES.created, 201);
    default:
      return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  }
}

function showTab(setup: TabSetup = {}) {
  return renderWithProviders(tab(setup));
}

function tab({
  characterTotal = null,
  context = CONTEXTS.firstBook,
  onShowAllBooks = null,
  onUrlUpdate,
  scope = SCOPES.firstBook,
  search = "",
  unfilteredTotal = null,
}: TabSetup) {
  return (
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <CharacterNotesTab
        characterTotal={characterTotal}
        context={context}
        contextControl={<button type="button">{CONTEXT_CONTROL}</button>}
        onShowAllBooks={onShowAllBooks}
        scope={scope}
        unfilteredTotal={unfilteredTotal}
      />
    </NuqsTestingAdapter>
  );
}

function urlSpy() {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  return {
    lastParams: () => Object.fromEntries(onUrlUpdate.mock.lastCall?.[0].searchParams ?? []),
    onUrlUpdate,
  };
}

beforeEach(() => {
  storedNotes = [NOTES.plain, NOTES.spoiler];
  respondToList = respondFromStoredNotes;

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterNotesTab scope", () => {
  it("reads the list and the counts of a chosen book as a scope, by page and without a book filter", async () => {
    showTab({ search: `noteBook=${BOOKS.first.id}` });

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(lastListRequest().get("sort")).toBe("page");
    for (const request of [...notesRequests(PATHS.list), ...notesRequests(PATHS.facets)]) {
      expect(request.get("contextBookId")).toBe(BOOKS.first.id);
      expect(request.get("contextCharacterId")).toBe(CHARACTER.id);
      expect(request.has("book")).toBe(false);
    }
    expect(screen.queryByText(FILTERS.unavailable.book)).not.toBeInTheDocument();
  });

  it("reads the notes of every book when the scope is global", async () => {
    showTab({ context: CONTEXTS.manyBooks, scope: SCOPES.global });

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.get("contextCharacterId")).toBe(CHARACTER.id);
    expect(request.has("contextBookId")).toBe(false);
    expect(request.has("book")).toBe(false);
  });

  it("falls back to the newest notes when a global scope meets a stored page sort", async () => {
    const { onUrlUpdate } = urlSpy();
    showTab({
      context: CONTEXTS.manyBooks,
      onUrlUpdate,
      scope: SCOPES.global,
      search: "noteSort=page",
    });

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(lastListRequest().get("sort")).toBe("newest");
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });

  it("offers no book filter in the drawer of a global scope", async () => {
    showTab({ context: CONTEXTS.manyBooks, scope: SCOPES.global });

    await userEvent.click(await screen.findByRole("button", { name: FILTERS.trigger }));

    const drawer = within(await screen.findByRole("dialog"));
    const { fields } = copy.archive.advancedFilters;
    expect(drawer.getByText(fields.category.placeholder)).toBeInTheDocument();
    expect(drawer.queryByText(fields.book.placeholder)).not.toBeInTheDocument();
  });

  it("keeps focus on the book control when the scope changes", async () => {
    const view = showTab({ context: CONTEXTS.manyBooks, scope: SCOPES.global });
    await screen.findByText(NOTES.plain.text);
    const control = screen.getByRole("button", { name: CONTEXT_CONTROL });
    await userEvent.click(control);

    view.rerender(tab({ context: CONTEXTS.firstBook, scope: SCOPES.firstBook }));

    await waitFor(() => expect(lastListRequest().get("contextBookId")).toBe(BOOKS.first.id));
    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(control).toHaveFocus();
  });
});

describe("CharacterNotesTab several books context", () => {
  const SUBSET = { context: CONTEXTS.manyBooks, scope: SCOPES.bothBooks } satisfies TabSetup;

  it("sends every selected book as the local context without a filter chip", async () => {
    showTab(SUBSET);

    await screen.findByText(NOTES.plain.text);
    for (const request of [...notesRequests(PATHS.list), ...notesRequests(PATHS.facets)]) {
      expect(request.getAll("book")).toEqual([BOOKS.first.id, BOOKS.second.id]);
      expect(request.get("contextCharacterId")).toBe(CHARACTER.id);
      expect(request.has("contextBookId")).toBe(false);
    }
    expect(screen.queryByRole("group", { name: FILTERS.activeLabel })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FILTERS.trigger })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FILTERS.clearAll })).not.toBeInTheDocument();
  });

  it("keeps the books and the tab when nothing matches and every criterion is cleared", async () => {
    const { lastParams, onUrlUpdate } = urlSpy();
    showTab({ ...SUBSET, onUrlUpdate, search: "noteFilter=favorite&tab=notes" });

    await screen.findByRole("heading", { name: copy.archive.emptyFilters.title });
    await userEvent.click(screen.getByRole("button", { name: FILTERS.clearAll }));

    await waitFor(() => expect(lastParams()).toEqual({ tab: "notes" }));
    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(lastListRequest().getAll("book")).toEqual([BOOKS.first.id, BOOKS.second.id]);
    expect(lastListRequest().get("filter")).toBe("all");
  });

  it("keeps the books, the sort and the tab when clear all resets the criteria above the list", async () => {
    const { lastParams, onUrlUpdate } = urlSpy();
    showTab({
      ...SUBSET,
      onUrlUpdate,
      search: "noteFilter=with_spoiler&noteCategory=plot&noteSort=oldest&tab=notes",
    });

    const active = within(await screen.findByRole("group", { name: FILTERS.activeLabel }));
    await userEvent.click(active.getByRole("button", { name: FILTERS.clearAll }));

    await waitFor(() => expect(lastParams()).toEqual({ noteSort: "oldest", tab: "notes" }));
    await waitFor(() => expect(lastListRequest().get("filter")).toBe("all"));
    expect(lastListRequest().getAll("book")).toEqual([BOOKS.first.id, BOOKS.second.id]);
    expect(lastListRequest().get("sort")).toBe("oldest");
  });

  it("commits a reset drawer as one URL update and keeps the books", async () => {
    const { lastParams, onUrlUpdate } = urlSpy();
    showTab({ ...SUBSET, onUrlUpdate, search: "noteCategory=plot&tab=notes" });
    await userEvent.click(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    );
    const drawer = within(await screen.findByRole("dialog", { name: FILTERS.title }));

    await userEvent.click(drawer.getByRole("button", { name: FILTERS.reset }));
    expect(onUrlUpdate).not.toHaveBeenCalled();
    await userEvent.click(drawer.getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(lastParams()).toEqual({ tab: "notes" });
    await waitFor(() => expect(lastListRequest().getAll("category")).toEqual([]));
    expect(lastListRequest().getAll("book")).toEqual([BOOKS.first.id, BOOKS.second.id]);
  });

  it("writes nothing and keeps the books when an unchanged drawer is applied", async () => {
    const { onUrlUpdate } = urlSpy();
    showTab({ ...SUBSET, onUrlUpdate, search: "noteCategory=plot" });
    await userEvent.click(
      await screen.findByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    );
    const drawer = within(await screen.findByRole("dialog", { name: FILTERS.title }));

    await userEvent.click(drawer.getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onUrlUpdate).not.toHaveBeenCalled();
    expect(lastListRequest().getAll("book")).toEqual([BOOKS.first.id, BOOKS.second.id]);
  });

  it("closes the drawer and drops its draft when the set of books changes", async () => {
    const { onUrlUpdate } = urlSpy();
    const { presence, sections } = copy.archive.advancedFilters;
    const firstBookOnly = { ...SUBSET.scope, bookIds: [BOOKS.first.id] };
    const view = showTab({ ...SUBSET, onUrlUpdate });
    await userEvent.click(await screen.findByRole("button", { name: FILTERS.trigger }));
    const drawer = within(await screen.findByRole("dialog", { name: FILTERS.title }));
    const pageChoice = within(drawer.getByRole("group", { name: sections.hasPage }));
    await userEvent.click(pageChoice.getByRole("radio", { name: presence.yes }));
    expect(pageChoice.getByRole("radio", { name: presence.yes })).toBeChecked();

    view.rerender(tab({ ...SUBSET, onUrlUpdate, scope: firstBookOnly }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(lastListRequest().getAll("book")).toEqual([BOOKS.first.id]));
    expect(lastListRequest().get("contextCharacterId")).toBe(CHARACTER.id);
    expect(onUrlUpdate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: FILTERS.trigger }));
    const reopened = within(await screen.findByRole("dialog", { name: FILTERS.title }));
    const reopenedPageChoice = within(reopened.getByRole("group", { name: sections.hasPage }));
    expect(reopenedPageChoice.getByRole("radio", { name: presence.any })).toBeChecked();
  });
});

describe("CharacterNotesTab own notes", () => {
  it("asks for every note of the character from the first request on", async () => {
    showTab();

    await screen.findByText(NOTES.plain.text);

    expect(notesRequests(PATHS.list)[0]?.get("contextCharacterId")).toBe(CHARACTER.id);
    expect(
      [...notesRequests(PATHS.list), ...notesRequests(PATHS.facets)].filter((query) =>
        query.has("readerSafe"),
      ),
    ).toEqual([]);
  });

  it("offers no reveal button and warns about no hidden notes next to the list", async () => {
    showTab();

    await screen.findByText(NOTES.plain.text);

    expect(
      screen.queryByRole("button", { name: REMOVED_COPY.revealButton }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(REMOVED_COPY.banner)).not.toBeInTheDocument();
  });

  it("lists a spoiler note as a closed card without its title, text and linked characters", async () => {
    showTab();

    expect(await screen.findByText(messages.common.spoiler.hidden)).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByText(SPOILER_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText(NOTES.spoiler.text)).not.toBeInTheDocument();
    expect(screen.queryByText(LINKED_CHARACTERS.chani.name)).not.toBeInTheDocument();
  });

  it("offers the spoiler quick filter from the start and narrows the list to spoiler notes", async () => {
    showTab();

    await userEvent.click(await screen.findByRole("radio", { name: QUICK_FILTERS.withSpoiler }));

    await waitFor(() => expect(screen.queryByText(NOTES.plain.text)).not.toBeInTheDocument());
    expect(screen.getByText(messages.common.spoiler.hidden)).toBeInTheDocument();
  });
});

describe("CharacterNotesTab filters", () => {
  it("explains why filtering by other characters leaves spoiler notes out", async () => {
    showTab();

    await userEvent.click(await screen.findByRole("button", { name: FILTERS.trigger }));

    expect(
      within(await screen.findByRole("dialog")).getByText(
        "Щоб уникнути спойлерів, фільтрація за іншими персонажами виконується лише серед нотаток без спойлерів.",
      ),
    ).toBeInTheDocument();
  });

  it("offers no hidden-search opt-in and never asks for hidden matches from a character", async () => {
    showTab();

    await userEvent.click(await screen.findByRole("button", { name: FILTERS.trigger }));
    const sheet = await screen.findByRole("dialog");

    expect(
      within(sheet).queryByRole("checkbox", { name: messages.common.spoiler.hiddenSearch.label }),
    ).not.toBeInTheDocument();
    expect(
      [...notesRequests(PATHS.list), ...notesRequests(PATHS.facets)].filter((query) =>
        query.has("includeHiddenSearch"),
      ),
    ).toEqual([]);
  });
});

describe("CharacterNotesTab layout", () => {
  it("shows the toolbar without a grid or list switch, even from an old grid link", async () => {
    showTab({ search: "?noteView=grid" });

    expect(await screen.findByRole("button", { name: FILTERS.trigger })).toBeVisible();
    expect(
      screen.queryByRole("radiogroup", { name: messages.common.collection.view.label }),
    ).not.toBeInTheDocument();
  });

  it("puts the book context before the toolbar and never among the active filters", async () => {
    showTab({
      context: CONTEXTS.manyBooks,
      scope: SCOPES.bothBooks,
      search: "noteCategory=plot",
    });

    const search = await screen.findByRole("textbox", { name: copy.archive.character.searchLabel });
    const control = screen.getByRole("button", { name: CONTEXT_CONTROL });
    const active = within(screen.getByRole("group", { name: FILTERS.activeLabel }));
    const removeFilter = new RegExp(`^${translateFilters("removeFilter", { label: "" })}`, "u");

    expect(control.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(active.getAllByRole("button", { name: removeFilter })).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });
});

describe("CharacterNotesTab list states", () => {
  it("keeps the add button in the heading but shows no toolbar while the first notes load", () => {
    respondToList = () => new Promise<Response>(() => undefined);
    showTab();

    expect(screen.getByRole("heading", { name: copy.characterTab.title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CONTEXT_CONTROL })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.archive.addNote })).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: QUICK_FILTERS.all })).not.toBeInTheDocument();
  });

  it("shows placeholders without a toolbar while a book known to have no notes loads", async () => {
    respondToList = () => new Promise<Response>(() => undefined);
    showTab({ unfilteredTotal: 0 });

    expect(await screen.findByLabelText(copy.states.loading)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.archive.addNote })).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: QUICK_FILTERS.all })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.characterTab.empty.bookTitle }),
    ).not.toBeInTheDocument();
  });

  it("keeps the add button while a book known to have notes loads", async () => {
    respondToList = () => new Promise<Response>(() => undefined);
    showTab({ unfilteredTotal: 2 });

    expect(await screen.findByRole("button", { name: copy.archive.addNote })).toBeInTheDocument();
  });

  it.each<{ name: string; setup: TabSetup; title: string }>([
    { name: "book", setup: {}, title: copy.characterTab.empty.bookTitle },
    {
      name: "global",
      setup: { context: CONTEXTS.manyBooks, scope: SCOPES.global },
      title: copy.characterTab.empty.title,
    },
    {
      name: "several books",
      setup: { context: CONTEXTS.manyBooks, scope: SCOPES.bothBooks },
      title: copy.characterTab.empty.subsetTitle,
    },
  ])(
    "invites to write the first note of an empty $name scope with a single add button",
    async ({ setup, title }) => {
      storedNotes = [];
      showTab(setup);

      expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: CONTEXT_CONTROL })).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: copy.archive.addNote })).toHaveLength(1);
      expect(screen.queryByRole("radio", { name: QUICK_FILTERS.all })).not.toBeInTheDocument();
    },
  );

  it("names a confirmed empty scope and keeps the filters left in the URL reachable", async () => {
    storedNotes = [];
    showTab({ search: "noteFilter=favorite&noteQ=пустеля", unfilteredTotal: 0 });

    expect(
      await screen.findByRole("heading", { name: copy.characterTab.empty.bookTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: QUICK_FILTERS.all })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.characterTab.emptySearch.title }),
    ).not.toBeInTheDocument();
  });

  it.each<{ characterTotal: Nullable<number>; name: string; offered: boolean }>([
    {
      characterTotal: 2,
      name: "offers every book when the character has notes elsewhere",
      offered: true,
    },
    {
      characterTotal: null,
      name: "offers no way to every book while the other notes are unknown",
      offered: false,
    },
    {
      characterTotal: 0,
      name: "offers no way to every book when the character has no notes at all",
      offered: false,
    },
  ])("$name", async ({ characterTotal, offered }) => {
    storedNotes = [];
    showTab({ characterTotal, onShowAllBooks: vi.fn<() => void>(), unfilteredTotal: 0 });

    await screen.findByRole("heading", { name: copy.characterTab.empty.bookTitle });

    expect(
      screen.queryAllByRole("button", {
        name: messages.characters.page.hub.contextRecovery.showAllBooks,
      }),
    ).toHaveLength(offered ? 1 : 0);
    expect(screen.getAllByRole("button", { name: copy.archive.addNote })).toHaveLength(1);
  });

  it("changes only the book scope of the tab and moves focus to the heading", async () => {
    const onShowAllBooks = vi.fn<() => void>();
    storedNotes = [];
    showTab({ characterTotal: 2, onShowAllBooks, unfilteredTotal: 0 });

    await userEvent.click(
      await screen.findByRole("button", {
        name: messages.characters.page.hub.contextRecovery.showAllBooks,
      }),
    );

    expect(onShowAllBooks).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus();
  });

  it("does not call a scope empty while its total is unknown and filters are on", async () => {
    storedNotes = [];
    showTab({ search: "noteFilter=favorite" });

    expect(
      await screen.findByRole("heading", { name: copy.archive.emptyFilters.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: QUICK_FILTERS.all })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.characterTab.empty.bookTitle }),
    ).not.toBeInTheDocument();
  });

  it("lists loaded notes even when the known total still says there are none", async () => {
    showTab({ unfilteredTotal: 0 });

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: QUICK_FILTERS.all })).toBeInTheDocument();
  });

  it("keeps the toolbar when filters match nothing and resets them without leaving the book", async () => {
    const { lastParams, onUrlUpdate } = urlSpy();
    showTab({
      onUrlUpdate,
      search: `noteBook=${BOOKS.first.id}&noteFilter=favorite&noteSort=oldest`,
      unfilteredTotal: 2,
    });

    await screen.findByRole("heading", { name: copy.archive.emptyFilters.title });
    expect(screen.getByRole("radio", { name: QUICK_FILTERS.all })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: FILTERS.clearAll }));

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(lastParams()).toEqual({ noteBook: BOOKS.first.id, noteSort: "oldest" });
    expect(lastListRequest().get("contextBookId")).toBe(BOOKS.first.id);
  });

  it("clears only the search when the search alone finds nothing", async () => {
    showTab({ search: "noteQ=Арракіс", unfilteredTotal: 2 });

    const emptyTitle = await screen.findByRole("heading", {
      name: copy.characterTab.emptySearch.title,
    });
    expect(screen.getByRole("radio", { name: QUICK_FILTERS.all })).toBeInTheDocument();
    const [, clearInEmptyState] = screen.getAllByRole("button", {
      name: copy.archive.toolbar.searchClear,
    });
    if (clearInEmptyState === undefined) throw new Error("no clear action in the empty state");
    await userEvent.click(clearInEmptyState);

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    expect(emptyTitle).not.toBeInTheDocument();
    expect(lastListRequest().has("search")).toBe(false);
  });

  it("clears the search and the filters together when both are on and nothing matches", async () => {
    showTab({ search: "noteQ=Арракіс&noteFilter=favorite", unfilteredTotal: 2 });

    await screen.findByRole("heading", { name: copy.characterTab.emptySearch.title });
    const clearInEmptyState = screen.getAllByRole("button", { name: FILTERS.clearAll }).at(-1);
    if (clearInEmptyState === undefined) throw new Error("no clear action in the empty state");
    await userEvent.click(clearInEmptyState);

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.has("search")).toBe(false);
    expect(request.get("filter")).toBe("all");
  });

  it("offers a retry instead of the empty state when an empty scope fails to load", async () => {
    respondToList = () => json({ message: "boom" }, 500);
    showTab({ unfilteredTotal: 0 });

    expect(await screen.findByRole("button", { name: copy.states.retry })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CONTEXT_CONTROL })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.characterTab.empty.bookTitle }),
    ).not.toBeInTheDocument();
  });

  it("lists the notes once a failed load is retried", async () => {
    respondToList = () => json({ message: "boom" }, 500);
    showTab();
    const retry = await screen.findByRole("button", { name: copy.states.retry });
    respondToList = respondFromStoredNotes;

    await userEvent.click(retry);

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
  });
});

describe("CharacterNotesTab changing notes", () => {
  it("lists a created note and confirms it with one plain toast", async () => {
    showTab();
    await userEvent.click(await screen.findByRole("button", { name: copy.archive.addNote }));
    const form = await screen.findByRole("dialog", { name: copy.form.createTitle });

    await userEvent.type(
      within(form).getByRole("textbox", { name: copy.form.text }),
      NOTES.created.text,
    );
    await userEvent.click(within(form).getByRole("button", { name: copy.form.submitCreate }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(NOTES.created.text)).toBeInTheDocument();
    expect(vi.mocked(toast.success).mock.calls).toEqual([[copy.toast.created]]);
  });

  it("moves focus to the heading once the only note is unlinked from the character", async () => {
    storedNotes = [NOTES.plain];
    showTab();
    await userEvent.click(await screen.findByRole("button", { name: copy.card.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: copy.actions.unlinkCharacter }),
    );

    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: copy.unlinkDialog.confirmAction,
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus(),
    );
    expect(screen.queryByText(NOTES.plain.text)).not.toBeInTheDocument();
  });
});

describe("CharacterNotesTab focus when its controls go away", () => {
  it("keeps the toolbar and the focus on the sort when the notes fail to load in the newly picked sort", async () => {
    showTab({ search: "noteSort=newest" });
    const sort = await screen.findByRole("combobox", {
      name: messages.common.collection.sort.label,
    });
    let failLoad: () => void = () => undefined;
    respondToList = () =>
      new Promise<Response>((resolve) => {
        failLoad = () => resolve(json({ message: "boom" }, 500));
      });

    await userEvent.click(sort);
    await userEvent.click(await screen.findByRole("option", { name: copy.archive.sort.oldest }));
    await waitFor(() => expect(lastListRequest().get("sort")).toBe("oldest"));
    await waitFor(() => expect(sort).toHaveFocus());
    failLoad();

    expect(await screen.findByRole("button", { name: copy.states.retry })).toBeInTheDocument();
    expect(sort).toBeInTheDocument();
    expect(sort).toHaveFocus();
  });

  it("moves focus to the heading when clearing the search reveals a character without notes", async () => {
    storedNotes = [];
    showTab({ search: "noteQ=пустеля" });

    await userEvent.clear(
      await screen.findByRole("textbox", { name: copy.archive.character.searchLabel }),
    );

    expect(
      await screen.findByRole("heading", { name: copy.characterTab.empty.bookTitle }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: copy.archive.character.searchLabel }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus(),
    );
  });

  it("returns focus to the heading add button when Escape closes the note form over an empty scope", async () => {
    storedNotes = [];
    showTab();
    const addNote = await screen.findByRole("button", { name: copy.archive.addNote });

    await userEvent.click(addNote);
    await screen.findByRole("dialog", { name: copy.form.createTitle });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(addNote).toHaveFocus());
  });
});
