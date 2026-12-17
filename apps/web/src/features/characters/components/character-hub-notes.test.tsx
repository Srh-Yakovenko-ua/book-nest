import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, BookNotesFacetsView, NoteView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  makeRelationshipGroupsPage,
  RELATIONSHIP_FIXTURE,
} from "@/features/character-relationships/model/relationships.fixtures";
import { makeBookNote } from "@/features/notes/model/notes.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
} from "../model/characters.fixtures";
import { CharacterDetailsPage } from "./character-details-page";

const router = { push: vi.fn(), replace: vi.fn() };
let pageSearch = new URLSearchParams();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => router,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => pageSearch,
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

type LinkedBook = { id: string; title: string };

const { book: FIRST_BOOK, geralt: GERALT, secondBook: SECOND_BOOK } = RELATIONSHIP_FIXTURE;
const UNLINKED_BOOK_ID = "9c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";

const copy = messages.notes.characterTab;
const addNote = messages.notes.archive.addNote;
const filters = messages.common.filters;
const hub = messages.characters.page.hub;

const NOTES_TAB = new RegExp(`^${messages.characters.facts.tabs.notes}`, "u");

const PATHS = {
  details: `/api/characters/${GERALT.id}`,
  exploreSummary: `/api/characters/${GERALT.id}/explore-summary`,
  facets: "/api/notes/books/facets",
  facts: `/api/characters/${GERALT.id}/facts`,
  groups: "/api/character-relationships/groups",
  notes: "/api/notes/books",
} as const;

const FACETS: BookNotesFacetsView = {
  authors: [],
  books: [],
  categories: [],
  characters: [],
  customCategories: [],
  quickCounts: { all: 0, favorite: 0, no_spoiler: 0, pinned: 0, with_spoiler: 0 },
};

const firstBookNote = noteIn(FIRST_BOOK, "Ґеральт не бере грошей за стригу.");
const secondBookNote = noteIn(SECOND_BOOK, "Ґеральт знаходить Цірі у Брокілоні.");

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let appearances: BookCharacterView[];
let storedNotes: NoteView[];

function appearanceIn(book: LinkedBook): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook(book),
    bookId: book.id,
    characterId: GERALT.id,
    id: `appearance-${book.id}`,
  });
}

function findNotesPanel(): Promise<HTMLElement> {
  return screen.findByRole("tabpanel", { name: NOTES_TAB });
}

function jsonResponse(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function noteIn(book: LinkedBook, text: string): NoteView {
  return makeBookNote({
    book: { author: "Анджей Сапковський", cover: null, ...book },
    id: `note-${book.id}`,
    text,
  });
}

function notesIn(bookId: Nullable<string>): NoteView[] {
  return storedNotes.filter((note) => bookId === null || note.book?.id === bookId);
}

function notesRequests(): Record<string, string>[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === PATHS.notes)
    .map((url) => Object.fromEntries(url.searchParams));
}

async function openBookWithoutNotes(): Promise<HTMLElement> {
  showPage(`tab=notes&noteBook=${SECOND_BOOK.id}`);
  const panel = await findNotesPanel();
  await within(panel).findByRole("heading", { name: copy.empty.bookTitle });
  return panel;
}

function pageOf<T>(items: T[]) {
  return {
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: items.length,
  };
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname, searchParams } = new URL(String(input), "http://localhost");
  const route = `${(init?.method ?? "GET").toUpperCase()} ${pathname}`;
  switch (route) {
    case `GET ${PATHS.details}`:
      return jsonResponse(makeCharacterDetails({ appearances, ...GERALT }));
    case `GET ${PATHS.exploreSummary}`:
      return jsonResponse({
        books: appearances.map(({ bookId }) =>
          makeCharacterBookExploreSummary({ bookId, notesCount: notesIn(bookId).length }),
        ),
        characterId: GERALT.id,
      });
    case `GET ${PATHS.facets}`:
      return jsonResponse(FACETS);
    case `GET ${PATHS.facts}`:
      return jsonResponse(pageOf([]));
    case `GET ${PATHS.groups}`:
      return jsonResponse(makeRelationshipGroupsPage([]));
    case `GET ${PATHS.notes}`:
      return jsonResponse(pageOf(notesIn(searchParams.get("contextBookId"))));
    default:
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

function showPage(search: string): () => Record<string, string> {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  pageSearch = new URLSearchParams(search);
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <CharacterDetailsPage characterId={GERALT.id} />
    </NuqsTestingAdapter>,
  );
  return () => Object.fromEntries(onUrlUpdate.mock.lastCall?.[0].searchParams ?? []);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  appearances = [appearanceIn(FIRST_BOOK), appearanceIn(SECOND_BOOK)];
  storedNotes = [firstBookNote];

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterHubNotes in a linked book without notes", () => {
  it("names the book of the URL in the select", async () => {
    const panel = await openBookWithoutNotes();

    expect(within(panel).getByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      SECOND_BOOK.title,
    );
    expect(panel).not.toHaveTextContent(SECOND_BOOK.id);
  });

  it("says the book has no notes yet instead of reporting a failed search", async () => {
    const panel = await openBookWithoutNotes();

    expect(panel).not.toHaveTextContent(/не знайдено/iu);
    expect(within(panel).queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("offers a single way to add a note", async () => {
    await openBookWithoutNotes();

    expect(screen.getAllByRole("button", { name: addNote })).toHaveLength(1);
  });

  it("switches only the notes scope to every book when the character has notes elsewhere", async () => {
    const lastUrl = showPage(`tab=notes&noteBook=${SECOND_BOOK.id}`);
    const panel = within(await findNotesPanel());
    await panel.findByRole("heading", { name: copy.empty.bookTitle });

    await userEvent.click(
      await panel.findByRole("button", { name: hub.contextRecovery.showAllBooks }),
    );

    expect(await panel.findByText(firstBookNote.text)).toBeInTheDocument();
    expect(panel.getByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      hub.bookContext.all,
    );
    expect(panel.getByRole("heading", { name: copy.title })).toHaveFocus();
    await waitFor(() => expect(lastUrl()).toEqual({ tab: "notes" }));
  });

  it("asks for the notes of the character in that book", async () => {
    await openBookWithoutNotes();

    expect(notesRequests()).toContainEqual(
      expect.objectContaining({ contextBookId: SECOND_BOOK.id, contextCharacterId: GERALT.id }),
    );
  });
});

describe("CharacterHubNotes in a book the character is not in", () => {
  it("explains that the book is unavailable and requests no list of notes", async () => {
    showPage(`tab=notes&noteBook=${UNLINKED_BOOK_ID}`);

    const panel = within(await findNotesPanel());
    expect(
      await panel.findByRole("heading", { name: hub.contextRecovery.title }),
    ).toBeInTheDocument();
    expect(
      panel.getByRole("button", { name: hub.contextRecovery.showAllBooks }),
    ).toBeInTheDocument();
    await screen.findByRole("button", { name: "1 нотатка" });
    expect(notesRequests().map((query) => query.contextBookId ?? "every book")).toEqual([
      "every book",
    ]);
  });

  it("returns to the notes of every book and drops noteBook from the URL", async () => {
    const lastUrl = showPage(`tab=notes&noteBook=${UNLINKED_BOOK_ID}`);
    const panel = within(await findNotesPanel());

    await userEvent.click(
      await panel.findByRole("button", { name: hub.contextRecovery.showAllBooks }),
    );

    expect(await panel.findByText(firstBookNote.text)).toBeInTheDocument();
    expect(panel.getByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      hub.bookContext.all,
    );
    await waitFor(() => expect(lastUrl()).toEqual({ tab: "notes" }));
  });
});

describe("CharacterHubNotes of a character without books", () => {
  it("explains that notes need a book and offers no book select", async () => {
    appearances = [];
    storedNotes = [];
    showPage("tab=notes");

    const panel = within(await findNotesPanel());

    expect(await panel.findByRole("heading", { name: copy.noBooks.title })).toBeInTheDocument();
    expect(panel.queryByRole("combobox")).not.toBeInTheDocument();
  });
});

describe("CharacterHubNotes with several books in the URL", () => {
  const SEVERAL_BOOKS_SEARCH = `tab=notes&noteBook=${FIRST_BOOK.id},${SECOND_BOOK.id}`;

  beforeEach(() => {
    storedNotes = [firstBookNote, secondBookNote];
  });

  it("counts the chosen books in the select", async () => {
    showPage(SEVERAL_BOOKS_SEARCH);

    const panel = within(await findNotesPanel());

    expect(await panel.findByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      "Вибрані книги (2)",
    );
  });

  it("shows the chosen books in the select only, never as an active filter chip", async () => {
    showPage(`${SEVERAL_BOOKS_SEARCH}&noteCategory=plot`);
    const panel = within(await findNotesPanel());
    await panel.findByText(firstBookNote.text);

    const active = within(panel.getByRole("group", { name: filters.activeLabel }));
    const removeFilter = new RegExp(`^${filters.removeFilter.replace("{label}", "")}`, "u");
    expect(active.getAllByRole("button", { name: removeFilter })).toHaveLength(1);
    expect(panel.getAllByText(/Вибрані книги/u)).toHaveLength(1);
  });

  it("keeps the chosen books, the sort and the tab when every criterion is cleared", async () => {
    const lastUrl = showPage(`${SEVERAL_BOOKS_SEARCH}&noteCategory=plot&noteSort=oldest`);
    const panel = within(await findNotesPanel());
    const active = within(await panel.findByRole("group", { name: filters.activeLabel }));

    await userEvent.click(active.getByRole("button", { name: filters.clearAll }));

    await waitFor(() =>
      expect(lastUrl()).toEqual({
        noteBook: `${FIRST_BOOK.id},${SECOND_BOOK.id}`,
        noteSort: "oldest",
        tab: "notes",
      }),
    );
    expect(panel.getByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      "Вибрані книги (2)",
    );
  });

  it("replaces the chosen books with the picked one", async () => {
    const lastUrl = showPage(SEVERAL_BOOKS_SEARCH);
    const panel = within(await findNotesPanel());
    await panel.findByText(firstBookNote.text);

    await userEvent.click(panel.getByRole("combobox", { name: hub.bookContext.label }));
    await userEvent.click(await screen.findByRole("option", { name: SECOND_BOOK.title }));

    await waitFor(() => expect(lastUrl()).toEqual({ noteBook: SECOND_BOOK.id, tab: "notes" }));
    await waitFor(() => expect(panel.queryByText(firstBookNote.text)).not.toBeInTheDocument());
    expect(await panel.findByText(secondBookNote.text)).toBeInTheDocument();
    expect(panel.getByRole("combobox", { name: hub.bookContext.label })).toHaveTextContent(
      SECOND_BOOK.title,
    );
  });
});
