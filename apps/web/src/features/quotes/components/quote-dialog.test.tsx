import "@testing-library/jest-dom/vitest";

import type { BookChapterUsageView, BookView } from "@app/shared";
import type { ReactNode } from "react";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeQuote } from "../model/quotes.fixtures";
import { QuoteDialog } from "./quote-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const bookBranch = messages.common.form.branch.book;
const bookPicker = messages.quotes.dialog.bookPicker;

const PICKED_BOOK = makeBookView({
  authors: [{ id: "author-1", name: "Френк Герберт" }],
  id: "picked-book",
  pagesCount: 300,
  title: "Месія Дюни",
});

const UNCOUNTED_BOOK = makeBookView({
  authors: [{ id: "author-1", name: "Френк Герберт" }],
  id: "uncounted-book",
  pagesCount: null,
  title: "Діти Дюни",
});

const LONGER_BOOK = makeBookView({
  authors: [{ id: "author-1", name: "Френк Герберт" }],
  id: "longer-book",
  pagesCount: 500,
  title: "Дюна",
});

const LIBRARY = [PICKED_BOOK, UNCOUNTED_BOOK, LONGER_BOOK];

const CHAPTERS_BY_BOOK: Record<string, BookChapterUsageView[]> = {
  "book-1": [{ chapter: "Епілог", count: 5 }],
  "picked-book": [{ chapter: "Пролог", count: 2 }],
};

const QUOTE = makeQuote();
const QUOTE_BOOK: BookSelectOption = {
  authorName: QUOTE.book.firstAuthorName,
  cover: QUOTE.book.cover,
  id: QUOTE.book.id,
  title: QUOTE.book.title,
};

const fetchMock = vi.fn();

let library: BookView[];
let respondToWrite: () => Promise<Response> | Response;

function bodySentWith(method: "PATCH" | "POST"): unknown {
  const write = fetchMock.mock.calls.find(
    ([, init]) => String((init as RequestInit | undefined)?.method).toUpperCase() === method,
  );
  if (write === undefined) throw new Error(`no ${method} request was sent`);
  return JSON.parse(String((write[1] as RequestInit).body));
}

function bookDetailRequests(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => /^\/api\/books\/[^/?]+$/.test(url) && url !== "/api/books/overview");
}

function booksPage(items: BookView[]): Response {
  return jsonResponse({
    items,
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: items.length,
  });
}

async function changeToLongerBook() {
  await userEvent.click(within(dialog()).getByRole("button", { name: "Змінити" }));
  await userEvent.click(await screen.findByRole("radio", { name: "Дюна Френк Герберт" }));
}

function chapterInput(): HTMLElement {
  return screen.getByLabelText("Розділ");
}

function dialog(): HTMLElement {
  return screen.getByRole("dialog");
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

async function openDetails() {
  const trigger = screen.getByRole("button", { name: messages.common.form.additional });
  if (trigger.getAttribute("aria-expanded") === "false") await userEvent.click(trigger);
}

function pageInput(): HTMLElement {
  return screen.getByLabelText("Сторінка");
}

function submitButton(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function writeRequests(): { method: string; url: string }[] {
  return fetchMock.mock.calls
    .map(([input, init]) => ({
      method: String((init as RequestInit | undefined)?.method ?? "GET").toUpperCase(),
      url: String(input),
    }))
    .filter((call) => call.method !== "GET");
}

beforeEach(() => {
  library = LIBRARY;
  respondToWrite = () => jsonResponse(QUOTE);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "POST" || method === "PATCH") return Promise.resolve(respondToWrite());
    if (url === "/api/books/overview")
      return Promise.resolve(jsonResponse(libraryOverview(library.length)));
    if (url.startsWith("/api/books?")) {
      const query = new URLSearchParams(url.slice(url.indexOf("?"))).get("q");
      return Promise.resolve(booksPage(query === null ? library : []));
    }
    const chaptersBookId = /^\/api\/books\/([^/?]+)\/chapters$/.exec(url)?.[1];
    if (chaptersBookId !== undefined)
      return Promise.resolve(jsonResponse({ chapters: CHAPTERS_BY_BOOK[chaptersBookId] ?? [] }));
    const book = LIBRARY.find(({ id }) => url === `/api/books/${id}`);
    if (book !== undefined)
      return Promise.resolve(jsonResponse({ ...book, notesCount: 0, quotesCount: 0 }));
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("QuoteDialog create mode with the book picker", () => {
  function renderCreate() {
    return renderWithProviders(
      <QuoteDialog mode="createWithBookPicker" onOpenChange={vi.fn()} open />,
    );
  }

  async function pickBook() {
    await userEvent.click(await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" }));
  }

  it("refuses to submit without a book and says why", async () => {
    renderCreate();
    await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" });

    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");
    await userEvent.click(submitButton("Додати цитату"));

    expect(await within(dialog()).findByText("Оберіть книгу")).toBeInTheDocument();
    expect(writeRequests()).toHaveLength(0);

    await pickBook();
    await waitFor(() => expect(submitButton("Додати цитату")).toBeEnabled());
  });

  it("keeps focus in the form and moves it to the book field when the submit fails", async () => {
    renderCreate();
    await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" });

    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");
    await userEvent.click(submitButton("Додати цитату"));

    await within(dialog()).findByText("Оберіть книгу");
    expect(submitButton("Додати цитату")).toBeEnabled();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Пошук за назвою або автором" }),
    );
  });

  it("marks the required fields as required for assistive tech", async () => {
    renderCreate();
    await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" });

    expect(screen.getByRole("radiogroup", { name: "Ваші книги" })).toHaveAttribute(
      "aria-required",
      "true",
    );
    expect(screen.getByLabelText(/Текст цитати/)).toHaveAttribute("aria-required", "true");
  });

  it("posts the quote to the chosen book", async () => {
    renderCreate();
    await pickBook();
    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");

    await userEvent.click(submitButton("Додати цитату"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(writeRequests()).toEqual([{ method: "POST", url: "/api/books/picked-book/quotes" }]);
  });

  it("shows the chosen book once, without a second preview", async () => {
    renderCreate();

    await pickBook();

    expect(within(dialog()).getAllByText("Месія Дюни")).toHaveLength(1);
  });

  it("posts the stored spelling of a chapter picked from the chosen book's suggestions", async () => {
    renderCreate();
    await pickBook();
    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");

    await openDetails();
    await userEvent.type(chapterInput(), "пролог");
    await userEvent.click(await screen.findByRole("option", { name: "Пролог використано 2 рази" }));
    await userEvent.click(submitButton("Додати цитату"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(bodySentWith("POST")).toMatchObject({ chapter: "Пролог" });
  });

  it("rejects a page beyond the picked book and accepts its last page", async () => {
    renderCreate();
    await pickBook();
    await waitFor(() => expect(pageInput()).toHaveAttribute("max", "300"));

    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");
    await userEvent.type(pageInput(), "301");
    await userEvent.click(submitButton("Додати цитату"));

    expect(await within(dialog()).findByText("У книзі лише 300 сторінок")).toBeInTheDocument();
    expect(writeRequests()).toHaveLength(0);

    await userEvent.clear(pageInput());
    await userEvent.type(pageInput(), "300");
    await userEvent.click(submitButton("Додати цитату"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(bodySentWith("POST")).toMatchObject({ page: 300 });
  });

  it("clears the page and its error once a change to a longer book is confirmed", async () => {
    renderCreate();
    await pickBook();
    await waitFor(() => expect(pageInput()).toHaveAttribute("max", "300"));

    await userEvent.type(pageInput(), "400");
    await userEvent.tab();
    expect(await within(dialog()).findByText("У книзі лише 300 сторінок")).toBeInTheDocument();

    await userEvent.click(within(dialog()).getByRole("button", { name: "Змінити" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Дюна Френк Герберт" }));
    await userEvent.click(await screen.findByRole("button", { name: bookBranch.confirm }));
    await waitFor(() => expect(pageInput()).toHaveAttribute("max", "500"));

    expect(within(dialog()).queryByText("У книзі лише 300 сторінок")).not.toBeInTheDocument();
    expect(pageInput()).toHaveAttribute("aria-invalid", "false");
    expect(pageInput()).toHaveValue(null);
  });

  it("keeps the book, chapter and page when the change of book is cancelled", async () => {
    renderCreate();
    await pickBook();
    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх");
    await userEvent.type(pageInput(), "12");
    await openDetails();
    await userEvent.type(chapterInput(), "Епілог");

    await changeToLongerBook();
    await userEvent.click(await screen.findByRole("button", { name: bookBranch.cancel }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(pageInput()).toHaveValue(12);
    expect(chapterInput()).toHaveValue("Епілог");
    await userEvent.click(submitButton("Додати цитату"));
    await waitFor(() =>
      expect(writeRequests()).toEqual([{ method: "POST", url: "/api/books/picked-book/quotes" }]),
    );
  });

  it("keeps the text when a change of book is confirmed", async () => {
    renderCreate();
    await pickBook();
    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх");
    await userEvent.type(pageInput(), "12");

    await changeToLongerBook();
    await userEvent.click(await screen.findByRole("button", { name: bookBranch.confirm }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await userEvent.click(submitButton("Додати цитату"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(writeRequests()[0]?.url).toBe("/api/books/longer-book/quotes");
    expect(bodySentWith("POST")).toMatchObject({ chapter: null, page: null, text: "Страх" });
  });

  it("changes the book without asking when nothing depends on it", async () => {
    renderCreate();
    await pickBook();

    await changeToLongerBook();

    await waitFor(() => expect(pageInput()).toHaveAttribute("max", "500"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("opens the additional options when the server refuses the chapter", async () => {
    respondToWrite = () =>
      jsonResponse({ errorsMessages: [{ field: "chapter", message: "bad" }] }, 400);
    renderCreate();
    await pickBook();
    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх");
    await userEvent.click(submitButton("Додати цитату"));

    expect(await screen.findByText(messages.common.form.errors.invalidValue)).toBeInTheDocument();
    expect(chapterInput()).toHaveAttribute("aria-invalid", "true");
    expect(submitButton(messages.common.form.additional)).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps the technical page limit when the picked book has no page count", async () => {
    renderCreate();
    await userEvent.click(await screen.findByRole("radio", { name: "Діти Дюни Френк Герберт" }));
    await waitFor(() => expect(bookDetailRequests()).toEqual(["/api/books/uncounted-book"]));

    await userEvent.type(screen.getByLabelText(/Текст цитати/), "Страх — убивця розуму.");
    await userEvent.type(pageInput(), "10001");
    await userEvent.click(submitButton("Додати цитату"));

    expect(
      await within(dialog()).findByText(/^Сторінка має бути не більшою за 10\s?000$/),
    ).toBeInTheDocument();
    expect(pageInput()).toHaveAttribute("max", "10000");
    expect(writeRequests()).toHaveLength(0);

    await userEvent.clear(pageInput());
    await userEvent.type(pageInput(), "10000");
    await userEvent.click(submitButton("Додати цитату"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(bodySentWith("POST")).toMatchObject({ page: 10000 });
  });

  it("renders the picker inline, without opening a second dialog", async () => {
    renderCreate();
    await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" });

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(dialog()).getByRole("radiogroup", { name: "Ваші книги" })).toBeInTheDocument();
  });

  it("says once that the search found nothing, instead of claiming there are no books", async () => {
    renderCreate();
    await screen.findByRole("radio", { name: "Месія Дюни Френк Герберт" });

    await userEvent.type(screen.getByRole("textbox", { name: bookPicker.search }), "Гамлет");

    expect(
      await within(dialog()).findByText(bookPicker.noMatch, { ignore: "[role=status]" }),
    ).toBeInTheDocument();
    expect(within(dialog()).queryByText(bookPicker.empty)).not.toBeInTheDocument();
  });

  it("offers to add the first book instead of the picker when the library is empty", async () => {
    library = [];
    renderCreate();

    expect(await within(dialog()).findByText(bookPicker.noBooks)).toBeInTheDocument();
    expect(
      within(dialog()).getByRole("link", { name: messages.books.firstBook.cta }),
    ).toHaveAttribute("href", "/books/new");
    expect(
      within(dialog()).queryByRole("radiogroup", { name: bookPicker.results }),
    ).not.toBeInTheDocument();
  });
});

describe("QuoteDialog edit mode", () => {
  function renderEdit(onOpenChange = vi.fn()) {
    return renderWithProviders(
      <QuoteDialog book={QUOTE_BOOK} mode="edit" onOpenChange={onOpenChange} open quote={QUOTE} />,
    );
  }

  it("shows the quote's book without any search field", () => {
    renderEdit();

    expect(within(dialog()).getByText("Дюна")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Пошук за назвою або автором")).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Ваші книги" })).not.toBeInTheDocument();
  });

  it("offers no affordance to move the quote to another book", () => {
    renderEdit();

    expect(screen.queryByRole("button", { name: "Змінити" })).not.toBeInTheDocument();
  });

  it("shows the quote's book once, without a second preview", () => {
    renderEdit();

    expect(within(dialog()).getAllByText("Дюна")).toHaveLength(1);
  });

  it("patches the quote on its owning book", async () => {
    renderEdit();

    await userEvent.type(screen.getByLabelText(/Текст цитати/), " Продовження.");
    await userEvent.click(submitButton("Зберегти зміни"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(writeRequests()).toEqual([{ method: "PATCH", url: "/api/books/book-1/quotes/quote-1" }]);
  });

  it("patches the quote with a chapter picked from its book's suggestions", async () => {
    renderEdit();

    await userEvent.clear(chapterInput());
    await userEvent.type(chapterInput(), "епі");
    await userEvent.click(
      await screen.findByRole("option", { name: "Епілог використано 5 разів" }),
    );
    await userEvent.click(submitButton("Зберегти зміни"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(bodySentWith("PATCH")).toMatchObject({ chapter: "Епілог" });
  });

  it("saves a new text without touching a saved page the book no longer has", async () => {
    renderWithProviders(
      <QuoteDialog
        book={{ ...QUOTE_BOOK, id: PICKED_BOOK.id }}
        mode="edit"
        onOpenChange={vi.fn()}
        open
        quote={makeQuote({ bookId: PICKED_BOOK.id, page: 999 })}
      />,
    );
    await waitFor(() => expect(pageInput()).toHaveAttribute("max", "300"));

    await userEvent.type(screen.getByLabelText(/Текст цитати/), " Далі.");
    await userEvent.click(submitButton("Зберегти зміни"));

    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(bodySentWith("PATCH")).toEqual({ text: `${QUOTE.text} Далі.` });
  });

  it("offers no save while nothing has changed", () => {
    renderEdit();

    expect(submitButton("Зберегти зміни")).toBeDisabled();
    expect(screen.getByText(messages.common.form.noChanges)).toBeInTheDocument();
  });

  it("cannot be dismissed while the edit is saving and closes once it lands", async () => {
    let releaseWrite: (response: Response) => void = () => undefined;
    respondToWrite = () =>
      new Promise<Response>((resolve) => {
        releaseWrite = resolve;
      });
    const onOpenChange = vi.fn();
    renderEdit(onOpenChange);

    await userEvent.type(screen.getByLabelText(/Текст цитати/), " Продовження.");
    await userEvent.click(submitButton("Зберегти зміни"));
    await waitFor(() => expect(submitButton("Зберегти зміни")).toBeDisabled());

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled();

    releaseWrite(jsonResponse(QUOTE));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Цитату оновлено"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
