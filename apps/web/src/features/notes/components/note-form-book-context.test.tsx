import "@testing-library/jest-dom/vitest";
import { NOTE_ERROR_CODES } from "@app/shared";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { makeRosterCharacter } from "@/features/character-relationships/model/relationships.fixtures";
import { makeCharacterDetails } from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookNote } from "../model/notes.fixtures";
import { NoteFormDialog } from "./note-form-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), success: vi.fn() }),
}));

type Reply = Promise<Response> | Response;

const form = messages.notes.form;
const bookBranch = messages.common.form.branch.book;
const copy = form.characters;
const check = messages.common.selectionCheck;
const addCopy = messages.characters.add;

const PEOPLE = {
  chani: { id: "5d7c2b1a-8e4f-4a3b-9c6d-1e2f3a4b5c6d", name: "Чані" },
  jessica: { id: "7f9e4d3c-a06b-4c5d-9e8f-3a4b5c6d7e8f", name: "Джессіка" },
  leto: { id: "8a0f5e4d-b17c-4d6e-8f9a-4b5c6d7e8f90", name: "Лето" },
  stilgar: { id: "6e8d3c2b-9f5a-4b4c-8d7e-2f3a4b5c6d7e", name: "Стілгар" },
} as const;

const TITLES = { a: "Дюна", b: "Месія", c: "Діти" } as const;

const BOOKS = [
  makeBookView({ id: "book-a", pagesCount: 300, title: TITLES.a }),
  makeBookView({ id: "book-b", pagesCount: 300, title: TITLES.b }),
  makeBookView({ id: "book-c", pagesCount: 300, title: TITLES.c }),
];

const DRAFT = "Пророцтво ще повернеться.";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let rosters: Record<string, { id: string; name: string }[]>;
let respondToCheck: (bookId: string) => Reply | undefined;
let respondToCreate: () => Reply;
let respondToSave: () => Reply;
let shelf: typeof BOOKS;

function bookGroup(): HTMLElement {
  return screen.getByRole("group", { name: form.entityLabel.book });
}

async function changeBook(title: string) {
  await userEvent.click(screen.getByRole("button", { name: form.bookPicker.change }));
  await pickBook(title);
}

async function changeBookAndConfirm(title: string) {
  await changeBook(title);
  const guard = await screen.findByRole("alertdialog", { name: bookBranch.title });
  await userEvent.click(within(guard).getByRole("button", { name: bookBranch.confirm }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
}

function checkRequests(bookId: string): string[][] {
  return requests("GET")
    .filter((url) => url.pathname === `/api/books/${bookId}/characters`)
    .map((url) => url.searchParams.getAll("characterIds"))
    .filter((ids) => ids.length > 0);
}

function chipNames(): string[] {
  const list = screen.queryByRole("list", { name: copy.selected });
  if (list === null) return [];
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function DialogHarness() {
  const [open, setOpen] = useState(true);
  return (
    <NoteFormDialog
      onOpenChange={setOpen}
      open={open}
      target={{ entityType: "book", mode: "pick" }}
    />
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function noteBodies(): unknown[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    if (init?.method !== "POST" || !String(input).endsWith("/notes")) return [];
    const body: unknown = JSON.parse(String(init.body));
    return [body];
  });
}

async function openCreation(name: string) {
  await openDetails();
  await userEvent.click(screen.getByRole("button", { name: copy.add }));
  await userEvent.type(await screen.findByRole("combobox", { name: copy.search }), name);
  await userEvent.click(
    await screen.findByRole("option", { name: copy.create.replace("{name}", name) }),
  );
  return screen.findByRole("dialog", { name: addCopy.title });
}

async function openDetails() {
  const trigger = screen.getByRole("button", { name: messages.common.form.additional });
  if (trigger.getAttribute("aria-expanded") === "false") await userEvent.click(trigger);
}

function page(items: unknown[]): Response {
  return jsonResponse({ items, page: 1, pagesCount: 1, pageSize: 100, totalCount: items.length });
}

async function pickBook(title: string) {
  await userEvent.click(await screen.findByRole("radio", { name: new RegExp(title) }));
}

async function pickCharacters(names: readonly string[]) {
  await openDetails();
  await userEvent.click(screen.getByRole("button", { name: copy.add }));
  for (const name of names) {
    await userEvent.click(await screen.findByRole("option", { name }));
  }
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
}

function removeName(name: string): string {
  return copy.remove.replace("{name}", name);
}

async function renderWithBook() {
  renderWithProviders(<DialogHarness />);
  await userEvent.type(await screen.findByRole("textbox", { name: form.text }), DRAFT);
  await pickBook(TITLES.a);
}

function requests(method: string): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? "GET").toUpperCase() === method)
    .map(([input]) => new URL(String(input), "http://localhost"));
}

function respond(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = (init?.method ?? "GET").toUpperCase();
  const [, bookId, resource] = /^\/api\/books\/([^/]+)(?:\/(.+))?$/.exec(url.pathname) ?? [];
  if (method === "POST" && resource === "notes") {
    return Promise.resolve(respondToSave());
  }
  if (method === "POST" && resource === "characters") return Promise.resolve(respondToCreate());
  if (url.pathname === "/api/books/overview") {
    const summary = {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total: BOOKS.length,
      wantToBuy: 0,
      wantToRead: 0,
    };
    return Promise.resolve(
      jsonResponse({ recentlyAdded: [], summary, topGenres: [], topTags: [] }),
    );
  }
  if (url.pathname === "/api/books") return Promise.resolve(page(shelf));
  if (url.pathname === "/api/characters/duplicate-candidates") {
    return Promise.resolve(jsonResponse({ candidates: [] }));
  }
  if (bookId !== undefined && resource === "characters") {
    return Promise.resolve(rosterReply(bookId, url.searchParams));
  }
  if (resource === "character-suggestions") {
    return Promise.resolve(jsonResponse({ suggestions: [] }));
  }
  if (resource === "chapters") return Promise.resolve(jsonResponse({ chapters: [] }));
  const book = BOOKS.find(({ id }) => id === bookId);
  if (book !== undefined && resource === undefined) {
    return Promise.resolve(jsonResponse({ ...book, notesCount: 0, quotesCount: 0 }));
  }
  return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
}

function rosterReply(bookId: string, params: URLSearchParams): Reply {
  const ids = params.getAll("characterIds");
  const held = ids.length === 0 ? undefined : respondToCheck(bookId);
  if (held !== undefined) return held;
  const search = params.get("search")?.toLowerCase() ?? "";
  return page(
    (rosters[bookId] ?? [])
      .filter(({ id }) => ids.length === 0 || ids.includes(id))
      .filter(({ name }) => name.toLowerCase().includes(search))
      .map(makeRosterCharacter),
  );
}

function saveButton(): HTMLElement {
  return screen.getByRole("button", { name: form.submitCreate });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  rosters = {
    "book-a": [PEOPLE.chani, PEOPLE.stilgar, PEOPLE.jessica],
    "book-b": [PEOPLE.jessica, PEOPLE.chani],
    "book-c": [PEOPLE.stilgar],
  };
  respondToCheck = () => undefined;
  respondToCreate = () => {
    rosters["book-a"] = [...(rosters["book-a"] ?? []), PEOPLE.leto];
    return jsonResponse(makeCharacterDetails(PEOPLE.leto), 201);
  };
  respondToSave = () => jsonResponse(makeBookNote());
  shelf = BOOKS;
  fetchMock.mockReset();
  fetchMock.mockImplementation(respond);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("NoteFormDialog characters after a book change", () => {
  it("keeps the shared characters in their order and hides every old name until then", async () => {
    const held = deferredResponse();
    respondToCheck = () => held.promise;
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name, PEOPLE.stilgar.name, PEOPLE.jessica.name]);

    await changeBookAndConfirm(TITLES.b);

    expect(await screen.findByText(check.checking)).toBeInTheDocument();
    for (const { name } of [PEOPLE.chani, PEOPLE.stilgar, PEOPLE.jessica]) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: removeName(name) })).not.toBeInTheDocument();
    }
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole("textbox", { name: form.text })).toHaveValue(DRAFT);

    held.resolve(page([PEOPLE.jessica, PEOPLE.chani].map(makeRosterCharacter)));

    expect(await screen.findByText(check.dropped.some)).toBeInTheDocument();
    expect(chipNames()).toEqual([
      expect.stringContaining(PEOPLE.chani.name),
      expect.stringContaining(PEOPLE.jessica.name),
    ]);
    expect(saveButton()).toBeEnabled();
  });

  it("does not claim that something was kept when no character fits the new book", async () => {
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name]);

    await changeBookAndConfirm(TITLES.c);

    expect(await screen.findByText(check.dropped.all)).toBeInTheDocument();
    expect(chipNames()).toEqual([]);
  });

  it("holds the save after a failed check and sends the characters once a retry succeeds", async () => {
    respondToCheck = () => jsonResponse({ message: "boom" }, 422);
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name]);

    await changeBookAndConfirm(TITLES.b);

    expect(await screen.findByText(check.failed)).toBeInTheDocument();
    expect(screen.queryByText(PEOPLE.chani.name)).not.toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    respondToCheck = () => undefined;
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(noteBodies()).toEqual([
        expect.objectContaining({ characterIds: [PEOPLE.chani.id], text: DRAFT }),
      ]),
    );
  });

  it("applies only the last book of a quick A, B, C switch to the characters of A", async () => {
    const heldB = deferredResponse();
    const heldC = deferredResponse();
    respondToCheck = (bookId) => (bookId === "book-b" ? heldB.promise : heldC.promise);
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name, PEOPLE.stilgar.name]);

    await changeBookAndConfirm(TITLES.b);
    await changeBookAndConfirm(TITLES.c);
    await waitFor(() =>
      expect(checkRequests("book-c")).toEqual([[PEOPLE.chani.id, PEOPLE.stilgar.id]]),
    );
    heldC.resolve(page([makeRosterCharacter(PEOPLE.stilgar)]));
    await waitFor(() =>
      expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.stilgar.name)]),
    );
    heldB.resolve(page([makeRosterCharacter(PEOPLE.chani)]));
    await heldB.promise;

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.stilgar.name)]);
  });

  it("never brings back a removed character on the way back to the first book", async () => {
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name, PEOPLE.jessica.name]);
    await userEvent.click(screen.getByRole("button", { name: removeName(PEOPLE.chani.name) }));

    await changeBookAndConfirm(TITLES.b);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await changeBookAndConfirm(TITLES.a);

    await waitFor(() => expect(checkRequests("book-a")).toEqual([[PEOPLE.jessica.id]]));
    await waitFor(() =>
      expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.jessica.name)]),
    );
  });
});

describe("NoteFormDialog with a selection deleted elsewhere", () => {
  const errors = messages.notes.errors;

  function rejection(status: number, code: string): Response {
    return jsonResponse({ code, message: "rejected" }, status);
  }

  it("says at the field that the book is gone and saves the same draft once it is back", async () => {
    await renderWithBook();
    respondToSave = () => rejection(404, NOTE_ERROR_CODES.bookNotFound);

    await userEvent.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(errors.entityGone.book);
    expect(toast.error).not.toHaveBeenCalled();
    expect(within(bookGroup()).getByText(TITLES.a)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: form.text })).toHaveValue(DRAFT);

    respondToSave = () => jsonResponse(makeBookNote());
    await userEvent.click(saveButton());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(noteBodies()).toHaveLength(2);
  });

  it("keeps the book locked while its save is still running", async () => {
    const held = deferredResponse();
    await renderWithBook();
    respondToSave = () => held.promise;

    await userEvent.click(saveButton());
    expect(screen.getByRole("button", { name: form.bookPicker.change })).toBeDisabled();
    held.resolve(rejection(404, NOTE_ERROR_CODES.bookNotFound));

    expect(await screen.findByRole("alert")).toHaveTextContent(errors.entityGone.book);
    expect(screen.getByRole("button", { name: form.bookPicker.change })).toBeEnabled();
  });

  it("says that a book the note is fixed to is gone", async () => {
    const book = { author: null, cover: null, id: "book-a", title: TITLES.a };
    renderWithProviders(
      <NoteFormDialog
        onOpenChange={vi.fn()}
        open
        target={{ entity: { book, type: "book" }, mode: "preselected" }}
      />,
    );
    await userEvent.type(await screen.findByRole("textbox", { name: form.text }), DRAFT);
    respondToSave = () => rejection(404, NOTE_ERROR_CODES.bookNotFound);

    await userEvent.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(errors.entityGone.book);
    expect(bookGroup()).toHaveAccessibleDescription(errors.entityGone.book);
  });

  it("names only the character that is gone, renames the other and removes neither", async () => {
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name, PEOPLE.stilgar.name]);
    rosters["book-a"] = [{ id: PEOPLE.chani.id, name: "Чані Кайнс" }];
    respondToSave = () => rejection(400, NOTE_ERROR_CODES.characterUnavailable);

    await userEvent.click(saveButton());

    const message = `У цій книзі більше немає персонажа: ${PEOPLE.stilgar.name}. Нотатку не збережено.`;
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(toast.error).not.toHaveBeenCalled();
    expect(chipNames()).toEqual([
      expect.stringContaining("Чані Кайнс"),
      expect.stringContaining(PEOPLE.stilgar.name),
    ]);

    await userEvent.click(screen.getByRole("button", { name: removeName(PEOPLE.stilgar.name) }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the general message when the characters cannot be checked", async () => {
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name]);
    respondToSave = () => rejection(400, NOTE_ERROR_CODES.characterUnavailable);
    respondToCheck = () => rejection(500, "internal_error");

    await userEvent.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.notes.toast.createError);
    expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.chani.name)]);
  });

  it("shows the new title after the renamed book is chosen again and keeps the page", async () => {
    await renderWithBook();
    await userEvent.type(screen.getByRole("spinbutton", { name: new RegExp(form.page) }), "12");
    shelf = [makeBookView({ id: "book-a", pagesCount: 300, title: "Арракіс" })];

    await userEvent.click(screen.getByRole("button", { name: form.bookPicker.change }));
    await userEvent.type(screen.getByRole("textbox", { name: form.bookPicker.search }), "Арр");
    await pickBook("Арракіс");

    expect(within(bookGroup()).getByText("Арракіс")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: new RegExp(form.page) })).toHaveValue(12);
  });
});

describe("NoteFormDialog guard before a book change", () => {
  it("keeps the whole draft when the book stays", async () => {
    await renderWithBook();
    await pickCharacters([PEOPLE.chani.name]);
    await userEvent.type(screen.getByLabelText(form.page), "87");

    await changeBook(TITLES.b);
    const guard = await screen.findByRole("alertdialog", { name: bookBranch.title });
    expect(guard).toHaveAccessibleDescription(bookBranch.description);
    await userEvent.click(within(guard).getByRole("button", { name: bookBranch.cancel }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText(form.page)).toHaveValue(87);
    expect(bookGroup()).toHaveTextContent(TITLES.a);
    expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.chani.name)]);
    expect(checkRequests("book-b")).toEqual([]);
  });

  it("clears the page and keeps the text once the change is confirmed", async () => {
    await renderWithBook();
    await userEvent.type(screen.getByLabelText(form.page), "87");

    await changeBookAndConfirm(TITLES.b);

    expect(bookGroup()).toHaveTextContent(TITLES.b);
    expect(screen.getByLabelText(form.page)).toHaveValue(null);
    expect(screen.getByRole("textbox", { name: form.text })).toHaveValue(DRAFT);
  });

  it("changes the book without asking when nothing depends on it", async () => {
    await renderWithBook();

    await changeBook(TITLES.b);

    await waitFor(() => expect(bookGroup()).toHaveTextContent(TITLES.b));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("NoteFormDialog creating a missing character", () => {
  it("adds the new character once and says so once", async () => {
    await renderWithBook();

    const child = await openCreation(PEOPLE.leto.name);
    expect(within(child).getByText(copy.createNotice)).toBeInTheDocument();
    await userEvent.click(
      await within(child).findByRole("button", { name: `Створити «${PEOPLE.leto.name}»` }),
    );

    await waitFor(() => expect(chipNames()).toEqual([expect.stringContaining(PEOPLE.leto.name)]));
    expect(vi.mocked(toast.success).mock.calls).toEqual([[copy.created]]);
    expect(checkRequests("book-a")).toEqual([[PEOPLE.leto.id]]);
    expect(screen.getByRole("textbox", { name: form.text })).toHaveValue(DRAFT);
    await waitFor(() => expect(screen.getByRole("button", { name: copy.add })).toHaveFocus());
  });

  it("closes only the child on Escape and returns to the search with its text", async () => {
    await renderWithBook();

    await openCreation(PEOPLE.leto.name);
    await userEvent.keyboard("{Escape}");

    const search = await screen.findByRole("combobox", { name: copy.search });
    await waitFor(() => expect(search).toHaveFocus());
    expect(search).toHaveValue(PEOPLE.leto.name);
    expect(requests("POST")).toEqual([]);
    expect(chipNames()).toEqual([]);
  });

  it("keeps the child and its name when the create fails", async () => {
    respondToCreate = () => jsonResponse({ message: "boom" }, 422);
    await renderWithBook();

    const child = await openCreation(PEOPLE.leto.name);
    await userEvent.click(
      await within(child).findByRole("button", { name: `Створити «${PEOPLE.leto.name}»` }),
    );

    expect(
      await within(child).findByText(messages.characters.toast.createError),
    ).toBeInTheDocument();
    expect(within(child).getByRole("textbox", { name: addCopy.searchLabel })).toHaveValue(
      PEOPLE.leto.name,
    );
  });

  it("offers no create while the book has a matching character", async () => {
    await renderWithBook();
    await openDetails();
    await userEvent.click(screen.getByRole("button", { name: copy.add }));
    await userEvent.type(await screen.findByRole("combobox", { name: copy.search }), "чані");

    await waitFor(() =>
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        expect.stringContaining(PEOPLE.chani.name),
      ]),
    );
  });

  it("does not select the new character when the book changed before it was read", async () => {
    const held = deferredResponse();
    respondToCheck = () => held.promise;
    await renderWithBook();

    const child = await openCreation(PEOPLE.leto.name);
    await userEvent.click(
      await within(child).findByRole("button", { name: `Створити «${PEOPLE.leto.name}»` }),
    );
    await waitFor(() => expect(checkRequests("book-a")).toHaveLength(1));
    await changeBook(TITLES.b);
    held.resolve(page([makeRosterCharacter(PEOPLE.leto)]));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(copy.notAttached));
    expect(chipNames()).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
