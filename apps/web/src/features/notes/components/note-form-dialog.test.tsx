import "@testing-library/jest-dom/vitest";

import type { BookChapterUsageView, BookView, NoteView, SeriesView } from "@app/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { QueryObserver } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { makeRosterCharacter } from "@/features/character-relationships/model/relationships.fixtures";
import { makeSeriesOverview, makeSeriesView } from "@/features/series/model/series.fixtures";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  fireEvent,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import type { NoteEntityRef } from "../model/note-entity";

import { notesKeys } from "../api/notes-keys";
import { makeBookNote, makeSeriesNote, NOTE_FIXTURE } from "../model/notes.fixtures";
import { NoteFormDialog } from "./note-form-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

type DialogTarget = ComponentProps<typeof NoteFormDialog>["target"];

type WriteCall = { body: Record<string, unknown>; method: string; url: string };

const NAMES = {
  bookGroup: "Книга",
  books: "Ваші книги",
  bookSearch: "Пошук книги за назвою або автором",
  categoryCharacters: "Персонажі",
  categoryClear: "Очистити категорію",
  categoryField: /^Категорія/,
  categoryPlaceholder: "Оберіть категорію",
  change: "Змінити",
  chapter: "Розділ",
  createTitle: "Додати нотатку",
  editTitle: "Редагувати нотатку",
  epilogueOption: "Епілог використано 2 рази",
  page: "Сторінка",
  partThreeOption: "Розділ III використано 4 рази",
  prologueOption: "Пролог використано 1 раз",
  removeLocation: "Прибрати збережене місце",
  restoreLocation: "Повернути збережене місце",
  savedLocation: "Збережене місце",
  seriesGroup: "Серія",
  seriesSearch: "Пошук серії за назвою або автором",
  submitCreate: "Додати нотатку",
  submitEdit: "Зберегти зміни",
  text: "Текст нотатки",
  title: "Заголовок",
} as const;

const DRAFT = "Пророцтво ще повернеться у третій частині.";

const CURRENT_CHARACTER = {
  avatarUrl: null,
  id: "0b0f9a8e-3c1d-4d6e-9f2a-7b8c9d0e1f2a",
  name: "Пол Атрейдес",
};

const LOCKED_CHARACTER_HINT = "Поточного персонажа закріплено за нотаткою";

const ROSTER = [
  { id: "5d7c2b1a-8e4f-4a3b-9c6d-1e2f3a4b5c6d", name: "Чані" },
  { id: "6e8d3c2b-9f5a-4b4c-8d7e-2f3a4b5c6d7e", name: "Стілгар" },
  { id: "7f9e4d3c-a06b-4c5d-9e8f-3a4b5c6d7e8f", name: "Джессіка" },
].map((character) => makeRosterCharacter(character));

const TEXT_EMPTY_ERROR = "Введіть текст нотатки.";

const LIBRARY: {
  books: BookView[];
  chapters: Record<string, BookChapterUsageView[]>;
  series: SeriesView[];
} = {
  books: [
    makeBookView({
      authors: [{ id: "author-1", name: "Френк Герберт" }],
      id: "book-1",
      pagesCount: 300,
      title: "Дюна",
    }),
    makeBookView({
      authors: [{ id: "author-2", name: "Урсула Ле Гуїн" }],
      id: "book-2",
      pagesCount: null,
      title: "Чарівник Земномор'я",
    }),
  ],
  chapters: {
    "book-1": [
      { chapter: "Розділ III", count: 4 },
      { chapter: "Пролог", count: 1 },
    ],
    "book-2": [{ chapter: "Епілог", count: 2 }],
  },
  series: [
    makeSeriesView({
      authors: [{ id: "author-1", name: "Френк Герберт" }],
      id: "series-1",
      name: "Хроніки Дюни",
    }),
    makeSeriesView({
      authors: [{ id: "author-3", name: "Ребекка Яррос" }],
      id: "series-2",
      name: "Емпіреї",
    }),
  ],
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let account: { books: BookView[]; series: SeriesView[] };
let respondToEntityNotes: () => Response;
let respondToWrite: (call: WriteCall) => Promise<Response>;

async function answerRepeat(answer: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: messages.common.outcome.repeat }),
  );
  const prompt = await screen.findByRole("alertdialog", {
    name: messages.common.outcome.repeatTitle,
  });
  await userEvent.click(within(prompt).getByRole("button", { name: answer }));
}

function bookDetailRequests(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => /^\/api\/books\/[^/?]+$/.test(url) && url !== "/api/books/overview");
}

function bookEntity(note: NoteView): NoteEntityRef {
  if (note.book === null) throw new Error("book note without book");
  return { book: note.book, type: "book" };
}

function chapterRequests(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.endsWith("/chapters"));
}

async function confirmBookChange() {
  await userEvent.click(
    await screen.findByRole("button", { name: messages.common.form.branch.book.confirm }),
  );
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function DialogHarness({ target }: { target: DialogTarget }) {
  const [open, setOpen] = useState(true);
  return <NoteFormDialog onOpenChange={setOpen} open={open} target={target} />;
}

function hangingBookNotesQuery(queryClient: QueryClient): () => void {
  const observer = new QueryObserver(queryClient, {
    queryFn: () => new Promise<never>(() => undefined),
    queryKey: notesKeys.byBook("book-1"),
  });
  return observer.subscribe(() => undefined);
}

function invalidatedKeys(spy: MockInstance<QueryClient["invalidateQueries"]>): QueryKey[] {
  return spy.mock.calls.flatMap(([filters]) =>
    filters?.queryKey === undefined ? [] : [filters.queryKey],
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryOverview(total: number) {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function noteFromWrite(call: WriteCall): NoteView {
  const base = call.url.startsWith("/api/series/") ? makeSeriesNote() : makeBookNote();
  return { ...base, ...call.body } as NoteView;
}

function noteReads() {
  return fetchMock.mock.calls.filter(([input, init]) => {
    const isRead = (init?.method ?? "GET").toUpperCase() === "GET";
    return isRead && /\/api\/books\/[^/?]+\/notes$/.test(String(input));
  });
}

async function onlyWrite(): Promise<WriteCall> {
  await waitFor(() => expect(writes()).toHaveLength(1));
  const [call] = writes();
  if (call === undefined) throw new Error("no write request was sent");
  return call;
}

async function openDetails() {
  const trigger = await screen.findByRole("button", { name: messages.common.form.additional });
  if (trigger.getAttribute("aria-expanded") === "false") await userEvent.click(trigger);
}

function page(items: unknown[]): Response {
  return jsonResponse({ items, page: 1, pagesCount: 1, pageSize: 20, totalCount: items.length });
}

async function pickBook(title: RegExp) {
  await userEvent.click(await screen.findByRole("radio", { name: title }));
}

async function pickCharacters(names: string[]) {
  await openDetails();
  const trigger = await screen.findByRole("button", { name: "Додати персонажа" });
  await userEvent.click(trigger);
  for (const name of names) {
    await userEvent.click(await screen.findByRole("option", { name }));
  }
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());
}

async function pickSeries(name: RegExp) {
  await userEvent.click(await screen.findByRole("radio", { name }));
}

function renderDialog(target: DialogTarget, queryClient?: QueryClient) {
  return renderWithProviders(<DialogHarness target={target} />, { queryClient });
}

function seriesEntity(note: NoteView): NoteEntityRef {
  if (note.series === null) throw new Error("series note without series");
  return { series: note.series, type: "series" };
}

async function submit(name: string) {
  await userEvent.click(screen.getByRole("button", { name }));
}

function writes(): WriteCall[] {
  return fetchMock.mock.calls
    .map(([input, init]) => ({
      body:
        init?.body === undefined ? {} : (JSON.parse(String(init.body)) as Record<string, unknown>),
      method: String(init?.method ?? "GET").toUpperCase(),
      url: String(input),
    }))
    .filter((call) => call.method !== "GET");
}

beforeEach(() => {
  account = { books: LIBRARY.books, series: LIBRARY.series };
  respondToEntityNotes = () => jsonResponse({ notes: [], totalCount: 0 });
  respondToWrite = (call) => Promise.resolve(jsonResponse(noteFromWrite(call)));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url === "/api/books/overview")
      return Promise.resolve(jsonResponse(libraryOverview(account.books.length)));
    if (method === "GET" && url === "/api/series/overview")
      return Promise.resolve(
        jsonResponse(makeSeriesOverview({ totalSeries: account.series.length })),
      );
    if (method === "GET" && url.startsWith("/api/books?")) {
      const query = new URLSearchParams(url.slice(url.indexOf("?"))).get("q");
      return Promise.resolve(page(query === null ? account.books : []));
    }
    if (method === "GET" && url.startsWith("/api/series?"))
      return Promise.resolve(page(account.series));
    if (method === "GET" && /^\/api\/books\/[^/?]+\/characters\?/.test(url))
      return Promise.resolve(page(ROSTER));
    if (method === "GET" && /^\/api\/books\/[^/?]+\/notes$/.test(url))
      return Promise.resolve(respondToEntityNotes());
    const chaptersBookId = /^\/api\/books\/([^/?]+)\/chapters$/.exec(url)?.[1];
    if (method === "GET" && chaptersBookId !== undefined)
      return Promise.resolve(jsonResponse({ chapters: LIBRARY.chapters[chaptersBookId] ?? [] }));
    const book = LIBRARY.books.find(({ id }) => url === `/api/books/${id}`);
    if (method === "GET" && book !== undefined)
      return Promise.resolve(jsonResponse({ ...book, notesCount: 0, quotesCount: 0 }));
    if (method !== "GET") {
      const body =
        init?.body === undefined ? {} : (JSON.parse(String(init.body)) as Record<string, unknown>);
      return respondToWrite({ body, method, url });
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("NoteFormDialog book create", () => {
  it("opens straight on the book picker without an entity-type step", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    const dialog = await screen.findByRole("dialog", { name: NAMES.createTitle });
    expect(within(dialog).getByRole("group", { name: NAMES.bookGroup })).toContainElement(
      within(dialog).getByRole("textbox", { name: NAMES.bookSearch }),
    );
    expect(
      within(dialog).queryByRole("textbox", { name: NAMES.seriesSearch }),
    ).not.toBeInTheDocument();
  });

  it("posts the note with chapter and page to the picked book", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), `  ${DRAFT}  `);
    await openDetails();
    await userEvent.type(screen.getByLabelText(NAMES.chapter), "Розділ III");
    await userEvent.type(screen.getByLabelText(NAMES.page), "87");
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("/api/books/book-1/notes");
    expect(call.body).toEqual({
      category: null,
      chapter: "Розділ III",
      customCategory: null,
      isFavorite: false,
      isPinned: false,
      isSpoiler: false,
      page: 87,
      text: DRAFT,
      title: null,
    });
  });

  it("sends null chapter and page when the book location is left empty", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ chapter: null, page: null });
  });

  it("sends the chosen flags", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await userEvent.click(screen.getByRole("switch", { name: "Містить спойлер" }));
    await openDetails();
    await userEvent.click(screen.getByRole("switch", { name: "Закріпити нотатку" }));
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ isFavorite: false, isPinned: true, isSpoiler: true });
  });

  it("closes the dialog once the note is saved", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Нотатку додано.");
  });

  it("refuses to submit without a book", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await screen.findByRole("radio", { name: /Дюна/ });

    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    expect(await screen.findByText("Оберіть книгу.")).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("refuses to submit a blank note", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), "   ");
    await submit(NAMES.submitCreate);

    expect(await screen.findByText("Введіть текст нотатки.")).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("says once that the book search found nothing, instead of claiming there are no books", async () => {
    const bookPicker = messages.notes.form.bookPicker;
    renderDialog({ entityType: "book", mode: "pick" });
    await screen.findByRole("radio", { name: /Дюна/ });

    await userEvent.type(screen.getByRole("textbox", { name: NAMES.bookSearch }), "Гамлет");

    expect(
      await screen.findByText(bookPicker.noMatch, { ignore: "[role=status]" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(bookPicker.empty)).not.toBeInTheDocument();
  });

  it("offers to add the first book instead of the picker when the library is empty", async () => {
    account = { ...account, books: [] };
    renderDialog({ entityType: "book", mode: "pick" });

    const dialog = await screen.findByRole("dialog", { name: NAMES.createTitle });
    expect(
      await within(dialog).findByRole("link", { name: messages.books.firstBook.cta }),
    ).toHaveAttribute("href", "/books/new");
    expect(within(dialog).getByText(messages.notes.form.bookPicker.empty)).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("textbox", { name: NAMES.bookSearch }),
    ).not.toBeInTheDocument();
  });
});

describe("NoteFormDialog book page limit", () => {
  it("rejects a page beyond the picked book and accepts its last page", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await waitFor(() => expect(screen.getByLabelText(NAMES.page)).toHaveAttribute("max", "300"));
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await userEvent.type(screen.getByLabelText(NAMES.page), "301");
    await submit(NAMES.submitCreate);

    expect(await screen.findByText("У книзі лише 300 сторінок.")).toBeInTheDocument();
    expect(writes()).toHaveLength(0);

    await userEvent.clear(screen.getByLabelText(NAMES.page));
    await userEvent.type(screen.getByLabelText(NAMES.page), "300");
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ page: 300 });
  });

  it("saves a new text without touching a saved page the book no longer has", async () => {
    const note = makeBookNote({ page: 301 });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    await waitFor(() => expect(screen.getByLabelText(NAMES.page)).toHaveAttribute("max", "300"));

    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toEqual({ text: `${NOTE_FIXTURE.text} Ще.` });
  });

  it("checks a saved page again once it is changed", async () => {
    const note = makeBookNote({ page: 301 });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    await waitFor(() => expect(screen.getByLabelText(NAMES.page)).toHaveAttribute("max", "300"));

    await userEvent.clear(screen.getByLabelText(NAMES.page));
    await userEvent.type(screen.getByLabelText(NAMES.page), "302");
    await submit(NAMES.submitEdit);

    expect(await screen.findByText("У книзі лише 300 сторінок.")).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("drops the page error once a book without that limit is picked", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await waitFor(() => expect(screen.getByLabelText(NAMES.page)).toHaveAttribute("max", "300"));
    await userEvent.type(screen.getByLabelText(NAMES.page), "400");
    await userEvent.tab();
    expect(await screen.findByText("У книзі лише 300 сторінок.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: NAMES.change }));
    await pickBook(/Чарівник Земномор/);
    await confirmBookChange();
    await waitFor(() => expect(bookDetailRequests()).toContain("/api/books/book-2"));

    await waitFor(() =>
      expect(screen.queryByText("У книзі лише 300 сторінок.")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText(NAMES.page)).toHaveAttribute("aria-invalid", "false");
  });

  it("keeps the technical limit when the book has no page count", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Чарівник Земномор/);
    await waitFor(() => expect(bookDetailRequests()).toEqual(["/api/books/book-2"]));
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await userEvent.type(screen.getByLabelText(NAMES.page), "5000");
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ page: 5000 });
  });
});

describe("NoteFormDialog series create", () => {
  it("shows no chapter or page inputs", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await screen.findByRole("radio", { name: /Хроніки Дюни/ });
    await openDetails();

    expect(screen.queryByLabelText(NAMES.chapter)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(NAMES.page)).not.toBeInTheDocument();
  });

  it("posts to the picked series without chapter or page keys", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await pickSeries(/Емпіреї/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("/api/series/series-2/notes");
    expect(call.body).toEqual({
      category: null,
      customCategory: null,
      isFavorite: false,
      isPinned: false,
      isSpoiler: false,
      text: DRAFT,
      title: null,
    });
  });

  it("names the entity group and search after the series", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await screen.findByRole("radio", { name: /Хроніки Дюни/ });

    expect(screen.getByRole("group", { name: NAMES.seriesGroup })).toContainElement(
      screen.getByRole("textbox", { name: NAMES.seriesSearch }),
    );
    expect(screen.getByRole("radiogroup", { name: "Ваші серії" })).toBeInTheDocument();
  });

  it("leads to the series catalog instead of the picker when there are no series", async () => {
    account = { ...account, series: [] };
    renderDialog({ entityType: "series", mode: "pick" });

    const dialog = await screen.findByRole("dialog", { name: NAMES.createTitle });
    expect(
      await within(dialog).findByRole("link", {
        name: messages.notes.archive.series.noEntities.cta,
      }),
    ).toHaveAttribute("href", "/series");
    expect(within(dialog).getByText(messages.notes.form.seriesPicker.empty)).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("textbox", { name: NAMES.seriesSearch }),
    ).not.toBeInTheDocument();
  });
});

describe("NoteFormDialog changing the picked entity", () => {
  it("keeps the typed draft when the picker is reopened with Змінити", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await pickBook(/Дюна/);

    await userEvent.click(screen.getByRole("button", { name: NAMES.change }));

    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(DRAFT);
    expect(await screen.findByRole("radio", { name: /Дюна/ })).toBeChecked();
    expect(screen.getByRole("radiogroup", { name: NAMES.books })).toBeInTheDocument();
  });

  it("sends the draft without the old chapter to the newly picked book after Змінити", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await openDetails();
    await userEvent.type(screen.getByLabelText(NAMES.chapter), "Пролог");
    await pickBook(/Дюна/);

    await userEvent.click(screen.getByRole("button", { name: NAMES.change }));
    await pickBook(/Чарівник/);
    await confirmBookChange();
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.url).toBe("/api/books/book-2/notes");
    expect(call.body).toMatchObject({ chapter: null, text: DRAFT });
  });

  it("keeps the draft when the series picker is reopened", async () => {
    renderDialog({ entityType: "series", mode: "pick" });
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await pickSeries(/Хроніки Дюни/);

    await userEvent.click(screen.getByRole("button", { name: NAMES.change }));

    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(DRAFT);
    expect(await screen.findByRole("radio", { name: /Хроніки Дюни/ })).toBeChecked();
  });
});

describe("NoteFormDialog failed submit", () => {
  beforeEach(() => {
    respondToWrite = () => Promise.resolve(jsonResponse({ message: "boom" }, 422));
  });

  it("keeps the dialog open and reports the failure", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);

    await submit(NAMES.submitCreate);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Не вдалося зберегти нотатку. Спробуйте ще раз.",
    );
    expect(screen.getByRole("dialog", { name: NAMES.createTitle })).toBeInTheDocument();
  });

  it("opens the additional options when the server refuses the title", async () => {
    respondToWrite = () =>
      Promise.resolve(jsonResponse({ errorsMessages: [{ field: "title", message: "bad" }] }, 400));
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);

    await submit(NAMES.submitCreate);

    expect(await screen.findByText(messages.common.form.errors.invalidValue)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: NAMES.title })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("button", { name: messages.common.form.additional })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("keeps the typed text and location", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await openDetails();
    await userEvent.type(screen.getByLabelText(NAMES.chapter), "Розділ III");
    await userEvent.type(screen.getByLabelText(NAMES.page), "87");

    await submit(NAMES.submitCreate);

    await screen.findByRole("alert");
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(DRAFT);
    expect(screen.getByLabelText(NAMES.chapter)).toHaveValue("Розділ III");
    expect(screen.getByLabelText(NAMES.page)).toHaveValue(87);
  });

  it("keeps the picked series and resends to it on retry", async () => {
    renderDialog({ entityType: "series", mode: "pick" });
    await pickSeries(/Емпіреї/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);
    await screen.findByRole("alert");

    respondToWrite = (call) => Promise.resolve(jsonResponse(noteFromWrite(call)));
    await submit(NAMES.submitCreate);

    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((call) => call.url)).toEqual([
      "/api/series/series-2/notes",
      "/api/series/series-2/notes",
    ]);
    expect(writes()[1]?.body).toMatchObject({ text: DRAFT });
  });
});

describe("NoteFormDialog when the answer to a create is lost", () => {
  beforeEach(() => {
    respondToWrite = () => Promise.reject(new TypeError("Failed to fetch"));
  });

  async function sendNote() {
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);
  }

  async function checkAgain() {
    const readsBefore = noteReads().length;
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.outcome.check }),
    );
    await waitFor(() => expect(noteReads()).toHaveLength(readsBefore + 1));
  }

  async function submitWithoutTheButton() {
    await openDetails();
    const title = screen.getByRole("textbox", { name: NAMES.title });
    await userEvent.type(title, "{Enter}");
    const form = title.closest("form");
    if (form === null) throw new Error("the title is outside a form");
    fireEvent.submit(form);
  }

  it("keeps the ordinary submit closed when the check finds no such note", async () => {
    await sendNote();

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(DRAFT);
    expect(toast.error).not.toHaveBeenCalled();

    await checkAgain();
    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    await submitWithoutTheButton();
    await checkAgain();

    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(DRAFT);
    expect(writes()).toHaveLength(1);
  });

  it("sends nothing when the reader backs out of creating the note again", async () => {
    await sendNote();

    await answerRepeat(messages.common.confirmation.cancel);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.outcome.repeat })).toHaveFocus(),
    );
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();
    expect(writes()).toHaveLength(1);
  });

  it("sends the note once more after the reader confirms the repeat", async () => {
    await sendNote();
    await screen.findByText(messages.common.outcome.unresolved);
    respondToWrite = (call) => Promise.resolve(jsonResponse(noteFromWrite(call)));

    await answerRepeat(messages.common.outcome.repeatConfirm);

    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: NAMES.createTitle })).not.toBeInTheDocument(),
    );
    expect(writes()).toHaveLength(2);
    expect(writes()[1]).toEqual(writes()[0]);
  });

  it("closes the submit again when the answer to a confirmed repeat is lost too", async () => {
    await sendNote();

    await answerRepeat(messages.common.outcome.repeatConfirm);
    await waitFor(() => expect(writes()).toHaveLength(2));

    expect(
      await screen.findByRole("button", { name: messages.common.outcome.repeat }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();
    await submitWithoutTheButton();
    await checkAgain();
    expect(writes()).toHaveLength(2);
  });

  it("names the note with the same text that the check found and still sends nothing", async () => {
    respondToEntityNotes = () =>
      jsonResponse({
        notes: [makeBookNote({ text: DRAFT, title: "Щойно збережена" })],
        totalCount: 1,
      });
    await sendNote();

    expect(await screen.findByText("Щойно збережена")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();

    await checkAgain();
    expect(await screen.findByText("Щойно збережена")).toBeInTheDocument();
    await submitWithoutTheButton();
    await checkAgain();

    expect(await screen.findByText("Щойно збережена")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled();
    expect(writes()).toHaveLength(1);
  });
});

describe("NoteFormDialog when the answer to an edit is lost", () => {
  it("sends no second save and only reads the notes on a check", async () => {
    respondToWrite = () => Promise.reject(new TypeError("Failed to fetch"));
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    const text = await screen.findByRole("textbox", { name: NAMES.text });
    await userEvent.clear(text);
    await userEvent.type(text, DRAFT);
    await openDetails();
    await submit(NAMES.submitEdit);
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    expect(screen.getByRole("button", { name: NAMES.submitEdit })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.title }), "{Enter}");
    await userEvent.click(check);

    await waitFor(() => expect(noteReads()).toHaveLength(2));
    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(text).toHaveValue(DRAFT);
    expect(screen.getByRole("button", { name: NAMES.submitEdit })).toBeDisabled();
    expect(writes()).toHaveLength(1);
  });
});

describe("NoteFormDialog submitting state", () => {
  it("disables submit while the request is in flight", async () => {
    const pending = deferredResponse();
    respondToWrite = () => pending.promise;
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);

    await submit(NAMES.submitCreate);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: NAMES.submitCreate })).toBeDisabled(),
    );
    pending.resolve(jsonResponse(makeBookNote()));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("sends a single request when submit is clicked twice", async () => {
    const pending = deferredResponse();
    respondToWrite = () => pending.promise;
    renderDialog({ entityType: "book", mode: "pick" });
    await pickBook(/Дюна/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);

    await userEvent.dblClick(screen.getByRole("button", { name: NAMES.submitCreate }));
    pending.resolve(jsonResponse(makeBookNote()));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(writes()).toHaveLength(1);
  });
});

describe("NoteFormDialog closing without waiting for refetches", () => {
  it("closes after a create while an invalidated query is still refetching", async () => {
    const queryClient = createTestQueryClient();
    const unsubscribe = hangingBookNotesQuery(queryClient);
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" }, queryClient);

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Нотатку додано.");
    unsubscribe();
  });

  it("closes after an edit while an invalidated query is still refetching", async () => {
    const queryClient = createTestQueryClient();
    const unsubscribe = hangingBookNotesQuery(queryClient);
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note }, queryClient);

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(NAMES.submitEdit);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    unsubscribe();
  });
});

describe("NoteFormDialog book edit", () => {
  it("shows the linked book read-only, without a picker", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    const group = await screen.findByRole("group", { name: NAMES.bookGroup });
    expect(within(group).getByText("Дюна")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: NAMES.bookSearch })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NAMES.change })).not.toBeInTheDocument();
  });

  it("titles the dialog for editing", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    expect(await screen.findByRole("dialog", { name: NAMES.editTitle })).toBeInTheDocument();
  });

  it("prefills the form from the note", async () => {
    const note = makeBookNote({ chapter: "Розділ III", page: 87 });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    expect(await screen.findByRole("textbox", { name: NAMES.text })).toHaveValue(NOTE_FIXTURE.text);
    expect(screen.getByLabelText(NAMES.chapter)).toHaveValue("Розділ III");
    expect(screen.getByLabelText(NAMES.page)).toHaveValue(87);
  });

  it("patches the note without any book reference", async () => {
    const note = makeBookNote({ chapter: "Розділ III", page: 87 });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Оновлено.");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.method).toBe("PATCH");
    expect(call.url).toBe("/api/notes/note-1");
    expect(call.body).toEqual({ text: `${NOTE_FIXTURE.text} Оновлено.` });
  });

  it("keeps a cleared saved page empty and patches the note without a page", async () => {
    const note = makeBookNote({ page: 42 });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    const pageInput = await screen.findByLabelText(NAMES.page);
    expect(pageInput).toHaveValue(42);

    await userEvent.clear(pageInput);
    expect(pageInput).toHaveDisplayValue("");

    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ page: null });
  });

  it("shows the placeholder after the category is cleared and patches the note without one", async () => {
    const note = makeBookNote({ category: "characters" });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    expect(await screen.findByRole("combobox", { name: NAMES.categoryField })).toHaveTextContent(
      NAMES.categoryCharacters,
    );

    await userEvent.click(screen.getByRole("button", { name: NAMES.categoryClear }));
    expect(screen.getByRole("combobox", { name: NAMES.categoryField })).toHaveTextContent(
      NAMES.categoryPlaceholder,
    );

    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ category: null });
  });

  it("reports a failed edit and keeps the dialog open", async () => {
    respondToWrite = () => Promise.resolve(jsonResponse({ message: "boom" }, 422));
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Оновлено.");
    await submit(NAMES.submitEdit);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Не вдалося оновити нотатку. Спробуйте ще раз.",
    );
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveValue(
      `${NOTE_FIXTURE.text} Оновлено.`,
    );
  });
});

describe("NoteFormDialog leaving the character context", () => {
  const discardChanges = messages.common.discardChanges;
  const opener = messages.notes.actions.edit;
  const removeCurrent = `Прибрати з вибраних: ${CURRENT_CHARACTER.name}`;
  const note = makeBookNote({
    characters: [
      { characterId: CURRENT_CHARACTER.id, name: CURRENT_CHARACTER.name },
      ...ROSTER.slice(0, 1),
    ].map(({ characterId, name }) => ({
      avatar: null,
      characterId,
      displayName: null,
      name,
      portrait: null,
    })),
  });

  function ContextEditHarness({ target }: { target: DialogTarget }) {
    const [open, setOpen] = useState(true);
    const openerRef = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={openerRef} type="button">
          {opener}
        </button>
        <NoteFormDialog
          onOpenChange={setOpen}
          open={open}
          returnFocusRef={openerRef}
          target={target}
        />
      </>
    );
  }

  function renderContextEdit(onLeave: () => void) {
    renderWithProviders(
      <ContextEditHarness
        target={{
          context: { characterId: CURRENT_CHARACTER.id, onLeave },
          entity: bookEntity(note),
          mode: "edit",
          note,
        }}
      />,
    );
  }

  async function saveFailedDetachingEdit() {
    respondToWrite = () => Promise.resolve(jsonResponse({ message: "boom" }, 422));
    await userEvent.click(await screen.findByRole("button", { name: removeCurrent }));
    await submit(NAMES.submitEdit);
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.notes.toast.updateError);
  }

  it("hands focus to the context once an edit without the current character is saved", async () => {
    const onLeave = vi.fn();
    renderContextEdit(onLeave);

    await userEvent.click(await screen.findByRole("button", { name: removeCurrent }));
    await submit(NAMES.submitEdit);

    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith(messages.notes.toast.updatedDetached);
    expect(screen.getByRole("button", { name: opener })).not.toHaveFocus();
  });

  it("returns focus to the opener when the saved edit keeps the current character", async () => {
    const onLeave = vi.fn();
    renderContextEdit(onLeave);

    await userEvent.click(await screen.findByRole("button", { name: "Прибрати з вибраних: Чані" }));
    await submit(NAMES.submitEdit);

    await waitFor(() => expect(screen.getByRole("button", { name: opener })).toHaveFocus());
    expect(toast.success).toHaveBeenCalledWith(messages.notes.toast.updated);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and stays in the context when a detaching edit fails", async () => {
    const onLeave = vi.fn();
    renderContextEdit(onLeave);

    await saveFailedDetachingEdit();

    expect(screen.getByRole("dialog", { name: NAMES.editTitle })).toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("returns focus to the opener when a failed detaching edit is discarded", async () => {
    const onLeave = vi.fn();
    renderContextEdit(onLeave);
    await saveFailedDetachingEdit();
    const dialog = screen.getByRole("dialog", { name: NAMES.editTitle });
    const cancel = within(dialog).getByRole("button", { name: messages.common.form.cancel });
    await waitFor(() => expect(cancel).toBeEnabled());

    await userEvent.click(cancel);
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: discardChanges.title })).getByRole(
        "button",
        { name: discardChanges.confirm },
      ),
    );

    await waitFor(() => expect(screen.getByRole("button", { name: opener })).toHaveFocus());
    expect(onLeave).not.toHaveBeenCalled();
  });
});

describe("NoteFormDialog series edit", () => {
  it("shows the linked series read-only, without a picker", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "edit", note });

    const group = await screen.findByRole("group", { name: NAMES.seriesGroup });
    expect(within(group).getByText("Хроніки Дюни")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: NAMES.seriesSearch })).not.toBeInTheDocument();
  });

  it("patches the note without any series reference", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "edit", note });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).not.toHaveProperty("seriesId");
    expect(call.body).not.toHaveProperty("series");
    expect(call.body).not.toHaveProperty("bookId");
  });

  it("offers no saved-location section when the note has none", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "edit", note });

    await screen.findByRole("dialog", { name: NAMES.editTitle });

    expect(screen.queryByRole("region", { name: NAMES.savedLocation })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(NAMES.chapter)).not.toBeInTheDocument();
  });
});

describe("NoteFormDialog legacy series location", () => {
  const legacyNote = () => makeSeriesNote({ chapter: "Том 2", page: 12 });

  function renderLegacy() {
    const note = legacyNote();
    renderDialog({ entity: seriesEntity(note), mode: "edit", note });
  }

  it("shows the saved location read-only instead of chapter and page inputs", async () => {
    renderLegacy();

    const section = await screen.findByRole("region", { name: NAMES.savedLocation });
    expect(within(section).getByText(/Том 2/)).toBeInTheDocument();
    expect(screen.queryByLabelText(NAMES.chapter)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(NAMES.page)).not.toBeInTheDocument();
  });

  it("leaves chapter and page out of an ordinary save", async () => {
    renderLegacy();

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Оновлено.");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).not.toHaveProperty("chapter");
    expect(call.body).not.toHaveProperty("page");
    expect(call.body).toMatchObject({ text: `${NOTE_FIXTURE.text} Оновлено.` });
  });

  it("clears chapter and page once the saved location is removed", async () => {
    renderLegacy();

    await userEvent.click(await screen.findByRole("button", { name: NAMES.removeLocation }));
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ chapter: null, page: null });
  });

  it("offers to restore the location after removing it", async () => {
    renderLegacy();

    await userEvent.click(await screen.findByRole("button", { name: NAMES.removeLocation }));

    expect(screen.getByRole("button", { name: NAMES.restoreLocation })).toBeInTheDocument();
    expect(screen.getByText("Збережене місце буде прибрано після збереження.")).toBeInTheDocument();
  });

  it("leaves chapter and page untouched when removal is undone before saving", async () => {
    renderLegacy();

    await userEvent.click(await screen.findByRole("button", { name: NAMES.removeLocation }));
    await userEvent.click(screen.getByRole("button", { name: NAMES.restoreLocation }));
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).not.toHaveProperty("chapter");
    expect(call.body).not.toHaveProperty("page");
  });
});

describe("NoteFormDialog preselected entity", () => {
  it("opens with the series already chosen and no picker", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "preselected" });

    const dialog = await screen.findByRole("dialog", { name: NAMES.createTitle });
    expect(within(dialog).getByText("Хроніки Дюни")).toBeInTheDocument();
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("shows the preselected book read-only, with no way to change it", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });

    const group = await screen.findByRole("group", { name: NAMES.bookGroup });
    expect(within(group).getByText("Дюна")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NAMES.change })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: NAMES.bookSearch })).not.toBeInTheDocument();
  });

  it("shows the preselected series read-only, with no way to change it", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "preselected" });

    const group = await screen.findByRole("group", { name: NAMES.seriesGroup });
    expect(within(group).getByText("Хроніки Дюни")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NAMES.change })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: NAMES.seriesSearch })).not.toBeInTheDocument();
  });

  it("posts to the preselected book", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.url).toBe("/api/books/book-1/notes");
  });
});

describe("NoteFormDialog chapter suggestions", () => {
  it("posts the stored spelling of a chapter picked from the book's suggestions", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), DRAFT);
    await openDetails();
    await userEvent.type(screen.getByLabelText(NAMES.chapter), "розділ");
    await userEvent.click(await screen.findByRole("option", { name: NAMES.partThreeOption }));
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ chapter: "Розділ III", text: DRAFT });
  });

  it("patches the note with a chapter picked from the book's suggestions", async () => {
    const note = makeBookNote({ chapter: "Розділ III" });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    const field = await screen.findByLabelText(NAMES.chapter);
    await userEvent.clear(field);
    await userEvent.type(field, "про");
    await userEvent.click(await screen.findByRole("option", { name: NAMES.prologueOption }));
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ chapter: "Пролог" });
  });

  it("asks for chapters only once a book is picked and suggests that book's chapters", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    await screen.findByRole("radio", { name: /Чарівник Земномор/ });
    expect(chapterRequests()).toEqual([]);

    await pickBook(/Чарівник Земномор/);
    await openDetails();
    await userEvent.click(screen.getByLabelText(NAMES.chapter));

    expect(await screen.findByRole("option", { name: NAMES.epilogueOption })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: NAMES.partThreeOption })).not.toBeInTheDocument();
    expect(chapterRequests()).toEqual(["/api/books/book-2/chapters"]);
  });

  it("never asks for chapters while writing a series note", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await pickSeries(/Хроніки Дюни/);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);
    await onlyWrite();

    expect(chapterRequests()).toEqual([]);
  });
});

describe("NoteFormDialog invalidation", () => {
  const KEYS = {
    bookDetails: ["/api/notes", "book", "book-1"],
    booksFacets: ["/api/notes", "archive", "books", "facets"],
    booksList: ["/api/notes", "archive", "books", "list"],
    booksOverview: ["/api/notes", "archive", "books", "overview"],
    booksSummary: ["/api/notes", "archive", "books", "summary"],
    seriesDetails: ["/api/notes", "series", "series-1"],
    seriesFacets: ["/api/notes", "archive", "series", "facets"],
    seriesList: ["/api/notes", "archive", "series", "list"],
    seriesOverview: ["/api/notes", "archive", "series", "overview"],
    seriesSummary: ["/api/notes", "archive", "series", "summary"],
  } as const;

  async function saveAndCollect(target: DialogTarget, submitName: string) {
    const queryClient = createTestQueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    renderDialog(target, queryClient);

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(submitName);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    return invalidatedKeys(spy);
  }

  it("refreshes the Books page list, facets, summary, overview and the book Details after a book create", async () => {
    const note = makeBookNote();

    const keys = await saveAndCollect(
      { entity: bookEntity(note), mode: "preselected" },
      NAMES.submitCreate,
    );

    expect(keys).toEqual(
      expect.arrayContaining([
        KEYS.booksList,
        KEYS.booksFacets,
        KEYS.booksSummary,
        KEYS.booksOverview,
        KEYS.bookDetails,
      ]),
    );
  });

  it("leaves the Series page list, facets and summary alone after a book create", async () => {
    const note = makeBookNote();

    const keys = await saveAndCollect(
      { entity: bookEntity(note), mode: "preselected" },
      NAMES.submitCreate,
    );

    expect(keys).not.toContainEqual(KEYS.seriesList);
    expect(keys).not.toContainEqual(KEYS.seriesFacets);
    expect(keys).not.toContainEqual(KEYS.seriesSummary);
  });

  it("refreshes the Series page list, facets, summary, overview and the series Details after a series create", async () => {
    const note = makeSeriesNote();

    const keys = await saveAndCollect(
      { entity: seriesEntity(note), mode: "preselected" },
      NAMES.submitCreate,
    );

    expect(keys).toEqual(
      expect.arrayContaining([
        KEYS.seriesList,
        KEYS.seriesFacets,
        KEYS.seriesSummary,
        KEYS.seriesOverview,
        KEYS.seriesDetails,
      ]),
    );
  });

  it("leaves every Books page query alone after a series create", async () => {
    const note = makeSeriesNote();

    const keys = await saveAndCollect(
      { entity: seriesEntity(note), mode: "preselected" },
      NAMES.submitCreate,
    );

    expect(keys).not.toContainEqual(KEYS.booksList);
    expect(keys).not.toContainEqual(KEYS.booksFacets);
    expect(keys).not.toContainEqual(KEYS.booksSummary);
    expect(keys).not.toContainEqual(KEYS.booksOverview);
  });

  it("refreshes the owner page list and Details but not the summary after an edit", async () => {
    const note = makeBookNote();

    const keys = await saveAndCollect(
      { entity: bookEntity(note), mode: "edit", note },
      NAMES.submitEdit,
    );

    expect(keys).toEqual(expect.arrayContaining([KEYS.booksList, KEYS.bookDetails]));
    expect(keys).not.toContainEqual(KEYS.booksSummary);
  });

  it("invalidates nothing when the create fails", async () => {
    respondToWrite = () => Promise.resolve(jsonResponse({ message: "boom" }, 422));
    const queryClient = createTestQueryClient();
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" }, queryClient);

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);
    await screen.findByRole("alert");

    expect(spy).not.toHaveBeenCalled();
  });
});

describe("NoteFormDialog title", () => {
  const TITLE = {
    limit: 120,
    saved: "Видіння Пола",
    tooLong: "Заголовок не може бути довшим за 120 символів.",
  } as const;

  const placements: { group: string; label: string; target: () => DialogTarget }[] = [
    {
      group: NAMES.bookGroup,
      label: "picking a book",
      target: () => ({ entityType: "book", mode: "pick" }),
    },
    {
      group: NAMES.seriesGroup,
      label: "picking a series",
      target: () => ({ entityType: "series", mode: "pick" }),
    },
    {
      group: NAMES.bookGroup,
      label: "editing a book note",
      target: () => {
        const note = makeBookNote();
        return { entity: bookEntity(note), mode: "edit", note };
      },
    },
    {
      group: NAMES.seriesGroup,
      label: "editing a series note",
      target: () => {
        const note = makeSeriesNote();
        return { entity: seriesEntity(note), mode: "edit", note };
      },
    },
  ];

  it.each(placements)(
    "shows the note text before the optional title when $label",
    async ({ group, target }) => {
      renderDialog(target());

      const entityGroup = await screen.findByRole("group", { name: group });
      await openDetails();
      const title = screen.getByRole("textbox", { name: NAMES.title });
      const text = screen.getByRole("textbox", { name: NAMES.text });

      expect(entityGroup).not.toContainElement(title);
      expect(entityGroup.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
        0,
      );
      expect(text.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    },
  );

  it("posts the trimmed title with a new book note", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await openDetails();
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.title }), "  Видіння Пола  ");
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ text: DRAFT, title: "Видіння Пола" });
  });

  it("posts the trimmed title with a new series note", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await pickSeries(/Емпіреї/);
    await openDetails();
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.title }), " Дракони ");
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.url).toBe("/api/series/series-2/notes");
    expect(call.body).toMatchObject({ title: "Дракони" });
  });

  it("posts a null title when the title is only whitespace", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await openDetails();
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.title }), "   ");
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ title: null });
  });

  it("prefills the saved title when editing", async () => {
    const note = makeBookNote({ title: TITLE.saved });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    expect(await screen.findByRole("textbox", { name: NAMES.title })).toHaveValue(TITLE.saved);
  });

  it("patches a null title once the saved title is cleared", async () => {
    const note = makeBookNote({ title: TITLE.saved });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    await userEvent.clear(await screen.findByRole("textbox", { name: NAMES.title }));
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.method).toBe("PATCH");
    expect(call.body).toEqual({ title: null });
  });

  it("patches the changed book note title trimmed", async () => {
    const note = makeBookNote({ title: TITLE.saved });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    const title = await screen.findByRole("textbox", { name: NAMES.title });
    await userEvent.clear(title);
    await userEvent.type(title, "  Пророцтво Ліет  ");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.url).toBe("/api/notes/note-1");
    expect(call.body).toMatchObject({ title: "Пророцтво Ліет" });
  });

  it("patches the changed series note title trimmed", async () => {
    const note = makeSeriesNote({ title: TITLE.saved });
    renderDialog({ entity: seriesEntity(note), mode: "edit", note });

    const title = await screen.findByRole("textbox", { name: NAMES.title });
    await userEvent.clear(title);
    await userEvent.type(title, " Шлях Атрідів ");
    await submit(NAMES.submitEdit);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ title: "Шлях Атрідів" });
  });

  it("saves a title exactly at the length limit", async () => {
    const title = "Д".repeat(TITLE.limit);
    renderDialog({ entityType: "book", mode: "pick" });

    await pickBook(/Дюна/);
    await openDetails();
    await userEvent.click(screen.getByRole("textbox", { name: NAMES.title }));
    await userEvent.paste(title);
    await userEvent.type(screen.getByRole("textbox", { name: NAMES.text }), DRAFT);
    await submit(NAMES.submitCreate);

    const call = await onlyWrite();
    expect(call.body).toMatchObject({ title });
  });

  it("refuses to save a title over the length limit and explains why", async () => {
    const note = makeBookNote({ title: "Д".repeat(TITLE.limit + 1) });
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), " Ще.");
    await submit(NAMES.submitEdit);

    expect(await screen.findByText(TITLE.tooLong)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: NAMES.title })).toHaveAccessibleDescription(
      TITLE.tooLong,
    );
    expect(writes()).toHaveLength(0);
  });
});

describe("NoteFormDialog focus", () => {
  it("starts on the book search when the book has to be picked", async () => {
    renderDialog({ entityType: "book", mode: "pick" });

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: NAMES.bookSearch })).toHaveFocus(),
    );
  });

  it("starts on the series search when the series has to be picked", async () => {
    renderDialog({ entityType: "series", mode: "pick" });

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: NAMES.seriesSearch })).toHaveFocus(),
    );
  });

  it("starts on the note text when editing", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });

    await waitFor(() => expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveFocus());
  });

  it("starts on the note text when the entity is preselected", async () => {
    const note = makeSeriesNote();
    renderDialog({ entity: seriesEntity(note), mode: "preselected" });

    await waitFor(() => expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveFocus());
  });

  it("keeps the linked characters optional on a plain book note", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });
    await openDetails();

    expect(screen.getByRole("group", { name: "Повʼязані персонажі" })).toBeInTheDocument();
    expect(screen.queryByText(LOCKED_CHARACTER_HINT)).not.toBeInTheDocument();
  });

  it("locks the current character and starts on the text without an early error", async () => {
    const note = makeBookNote();
    renderDialog({ character: CURRENT_CHARACTER, entity: bookEntity(note), mode: "preselected" });

    await waitFor(() => expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveFocus());
    expect(
      screen.getByText(
        messages.notes.form.characters.context.replace("{name}", CURRENT_CHARACTER.name),
      ),
    ).toBeInTheDocument();
    await openDetails();
    const group = screen.getByRole("group", { name: "Повʼязані персонажі" });
    expect(within(group).getByText(CURRENT_CHARACTER.name)).toBeInTheDocument();
    expect(within(group).getByText(LOCKED_CHARACTER_HINT)).toBeInTheDocument();
    expect(
      within(group).queryByRole("button", {
        name: `Прибрати з вибраних: ${CURRENT_CHARACTER.name}`,
      }),
    ).not.toBeInTheDocument();

    await userEvent.click(within(group).getByRole("button", { name: "Додати персонажа" }));

    expect(screen.queryByText(TEXT_EMPTY_ERROR)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveAttribute(
      "aria-invalid",
      "false",
    );
  });

  it("moves focus to the next chip and then to the add button as chips are removed", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });
    await pickCharacters(["Чані", "Стілгар"]);

    await userEvent.click(screen.getByRole("button", { name: "Прибрати з вибраних: Чані" }));
    expect(screen.getByRole("button", { name: "Прибрати з вибраних: Стілгар" })).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "Прибрати з вибраних: Стілгар" }));
    expect(screen.getByRole("button", { name: "Додати персонажа" })).toHaveFocus();
  });

  it("moves focus to the previous chip when the last chip is removed", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });
    await pickCharacters(["Чані", "Стілгар"]);

    await userEvent.click(screen.getByRole("button", { name: "Прибрати з вибраних: Стілгар" }));

    expect(screen.getByRole("button", { name: "Прибрати з вибраних: Чані" })).toHaveFocus();
  });

  it("skips the locked character chip and returns focus to the add button", async () => {
    const note = makeBookNote();
    renderDialog({ character: CURRENT_CHARACTER, entity: bookEntity(note), mode: "preselected" });
    await pickCharacters(["Чані"]);

    await userEvent.click(screen.getByRole("button", { name: "Прибрати з вибраних: Чані" }));

    expect(screen.getByRole("button", { name: "Додати персонажа" })).toHaveFocus();
  });

  it("marks a picker option as checked once it is selected", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "preselected" });
    await openDetails();
    await userEvent.click(await screen.findByRole("button", { name: "Додати персонажа" }));
    const option = await screen.findByRole("option", { name: "Чані" });
    expect(option).toHaveAttribute("aria-checked", "false");

    await userEvent.click(option);

    expect(screen.getByRole("option", { name: "Чані" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("option", { name: "Стілгар" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("wraps Tab from the last control back into the dialog", async () => {
    const note = makeBookNote();
    renderDialog({ entity: bookEntity(note), mode: "edit", note });
    const dialog = await screen.findByRole("dialog", { name: NAMES.editTitle });
    const controls = within(dialog).getAllByRole("button");
    const last = controls.at(-1);
    if (last === undefined) throw new Error("the dialog has no buttons");
    last.focus();

    await userEvent.tab();

    expect(last).not.toHaveFocus();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("keeps focus on the Tab target after a keyboard pick collapses the book list", async () => {
    renderDialog({ entityType: "book", mode: "pick" });
    const firstRow = await screen.findByRole("radio", { name: /Дюна/ });
    firstRow.focus();

    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await userEvent.tab();

    expect(screen.queryByRole("radiogroup", { name: NAMES.books })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveFocus();
  });

  it("keeps focus on the Tab target after a keyboard pick collapses the series list", async () => {
    renderDialog({ entityType: "series", mode: "pick" });
    const firstRow = await screen.findByRole("radio", { name: /Хроніки Дюни/ });
    firstRow.focus();

    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await userEvent.tab();

    expect(screen.queryByRole("radio", { name: /Емпіреї/ })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: NAMES.text })).toHaveFocus();
  });
});

describe("NoteFormDialog closing a draft", () => {
  const discardChanges = messages.common.discardChanges;

  function renderPreselected(onOpenChange: (open: boolean) => void) {
    renderWithProviders(
      <NoteFormDialog
        onOpenChange={onOpenChange}
        open
        target={{ entity: bookEntity(makeBookNote()), mode: "preselected" }}
      />,
    );
  }

  it("asks before Escape throws away a typed note and keeps the dialog", async () => {
    const onOpenChange = vi.fn();
    renderPreselected(onOpenChange);
    const dialog = await screen.findByRole("dialog", { name: NAMES.createTitle });

    await userEvent.type(within(dialog).getByRole("textbox", { name: NAMES.text }), DRAFT);
    await userEvent.keyboard("{Escape}");

    expect(
      await screen.findByRole("alertdialog", { name: discardChanges.title }),
    ).toHaveAccessibleDescription(discardChanges.description);
    expect(dialog).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes once throwing away the typed note is confirmed", async () => {
    const onOpenChange = vi.fn();
    renderPreselected(onOpenChange);

    await userEvent.type(await screen.findByRole("textbox", { name: NAMES.text }), DRAFT);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: discardChanges.title })).getByRole(
        "button",
        { name: discardChanges.confirm },
      ),
    );

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes on Escape at once when nothing was typed", async () => {
    const onOpenChange = vi.fn();
    renderPreselected(onOpenChange);
    await screen.findByRole("dialog", { name: NAMES.createTitle });

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
