import "@testing-library/jest-dom/vitest";

import type { BookNotesFacetsView, NoteCharacterView, NoteView, Nullable } from "@app/shared";
import type { ComponentProps } from "react";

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
  context?: Nullable<NoteCharacterContext>;
  onOpenBooks?: () => void;
  search?: string;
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
  manyBooks: {
    character: CHARACTER,
    scope: { books: [BOOKS.first, BOOKS.second], kind: "global" },
  },
  oneBook: { character: CHARACTER, scope: { books: [BOOKS.first], kind: "global" } },
} satisfies Record<string, NoteCharacterContext>;

const copy = messages.notes;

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

function notesRequests(pathname: string): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname)
    .map((url) => url.searchParams);
}

function respondFromStoredNotes(query: URLSearchParams): Promise<Response> {
  const items =
    query.get("filter") === "with_spoiler"
      ? storedNotes.filter((note) => note.isSpoiler)
      : storedNotes;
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

function showTab({
  context = CONTEXTS.oneBook,
  onOpenBooks = vi.fn(),
  search = "",
}: TabSetup = {}) {
  renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <CharacterNotesTab context={context} onOpenBooks={onOpenBooks} />
    </NuqsTestingAdapter>,
  );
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
  it("points a character without books to the books tab and asks for no notes", async () => {
    const onOpenBooks = vi.fn();
    showTab({ context: null, onOpenBooks });

    expect(
      screen.getByRole("heading", { name: copy.characterTab.noBooks.title }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.characterTab.noBooks.action }));

    expect(onOpenBooks).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists the notes of the only book in its scope, by page and without a book filter", async () => {
    showTab();

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.get("contextBookId")).toBe(BOOKS.first.id);
    expect(request.get("contextCharacterId")).toBe(CHARACTER.id);
    expect(request.get("sort")).toBe("page");
    expect(request.has("book")).toBe(false);
  });

  it("filters the notes of a character with many books by noteBook", async () => {
    showTab({ context: CONTEXTS.manyBooks, search: `noteBook=${BOOKS.second.id}` });

    expect(await screen.findByText(NOTES.plain.text)).toBeInTheDocument();
    const request = lastListRequest();
    expect(request.getAll("book")).toEqual([BOOKS.second.id]);
    expect(request.get("contextCharacterId")).toBe(CHARACTER.id);
    expect(request.has("contextBookId")).toBe(false);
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

    expect(await screen.findByText(copy.card.spoilerGate.title)).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByText(SPOILER_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText(NOTES.spoiler.text)).not.toBeInTheDocument();
    expect(screen.queryByText(LINKED_CHARACTERS.chani.name)).not.toBeInTheDocument();
  });

  it("offers the spoiler quick filter from the start and narrows the list to spoiler notes", async () => {
    showTab();

    await userEvent.click(await screen.findByRole("radio", { name: QUICK_FILTERS.withSpoiler }));

    await waitFor(() => expect(screen.queryByText(NOTES.plain.text)).not.toBeInTheDocument());
    expect(screen.getByText(copy.card.spoilerGate.title)).toBeInTheDocument();
  });
});

describe("CharacterNotesTab filters", () => {
  it("explains why filtering by other characters leaves spoiler notes out", async () => {
    showTab();

    await userEvent.click(
      await screen.findByRole("button", { name: copy.archive.advancedFilters.trigger }),
    );

    expect(
      within(await screen.findByRole("dialog")).getByText(
        "Щоб уникнути спойлерів, фільтрація за іншими персонажами виконується лише серед нотаток без спойлерів.",
      ),
    ).toBeInTheDocument();
  });
});

describe("CharacterNotesTab list states", () => {
  it("shows the heading without a toolbar or an add button while the first notes load", () => {
    respondToList = () => new Promise<Response>(() => undefined);
    showTab();

    expect(screen.getByRole("heading", { name: copy.characterTab.title })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.archive.addNote })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: QUICK_FILTERS.all })).not.toBeInTheDocument();
  });

  it("invites to write the first note and offers a single add button when there are none", async () => {
    storedNotes = [];
    showTab();

    expect(
      await screen.findByRole("heading", { name: copy.characterTab.empty.title }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.archive.addNote })).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: QUICK_FILTERS.all })).not.toBeInTheDocument();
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
        name: copy.unlinkDialog.confirm,
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus(),
    );
    expect(screen.queryByText(NOTES.plain.text)).not.toBeInTheDocument();
  });
});

describe("CharacterNotesTab focus when its controls go away", () => {
  it("moves focus to the heading when the notes fail to load in the newly picked sort", async () => {
    showTab({ search: "noteSort=newest" });
    const sort = await screen.findByRole("combobox", { name: copy.archive.toolbar.sortLabel });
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
    expect(
      screen.queryByRole("combobox", { name: copy.archive.toolbar.sortLabel }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus(),
    );
  });

  it("moves focus to the heading when clearing the search reveals a character without notes", async () => {
    storedNotes = [];
    showTab({ search: "noteQ=пустеля" });

    await userEvent.click(
      await screen.findByRole("button", { name: copy.archive.toolbar.searchClear }),
    );

    expect(
      await screen.findByRole("heading", { name: copy.characterTab.empty.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: copy.archive.character.searchLabel }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: copy.characterTab.title })).toHaveFocus(),
    );
  });

  it("returns focus to the add button of the empty state when Escape closes the note form", async () => {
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
