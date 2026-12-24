import type { BulkActionItemResult, BulkStatusPreviewItem } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import { SelectableSurface } from "@/components/bulk-selection/selectable-surface";
import { SelectionProvider, usePublishLoaded } from "@/components/bulk-selection/selection-context";
import { SelectionModeToggle } from "@/components/bulk-selection/selection-controls";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { LibraryBooksPage } from "../api/use-books";
import type { KnownBook } from "../model/known-book";

import { bookKeys } from "../api/book-keys";
import { toKnownBook } from "../model/known-book";
import { BookBulkActions } from "./book-bulk-actions";
import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";

const QUEUE_PATH = "/api/books/bulk/reading-queue";
const PREVIEW_PATH = "/api/books/bulk/status-preview";
const READING_STATUS_PATH = "/api/books/bulk/reading-status";

const bulk = messages.books.library.bulk;
const mode = messages.common.bulkSelection.mode;
const result = messages.common.bulkSelection.result;
const scope = messages.common.bulkSelection.scope;
const readingDialog = messages.books.library.readingStatusDialog;

const DUNE = knownBook("aaaaaaaa-aaaa-4aaa-8aaa-000000000001", "Дюна");
const SOLARIS = knownBook("aaaaaaaa-aaaa-4aaa-8aaa-000000000002", "Соляріс");
const WITCHER = knownBook("aaaaaaaa-aaaa-4aaa-8aaa-000000000003", "Відьмак");
const ROADSIDE = knownBook("aaaaaaaa-aaaa-4aaa-8aaa-000000000004", "Пікнік на узбіччі");
const HYPERION = knownBook("aaaaaaaa-aaaa-4aaa-8aaa-000000000005", "Гіперіон");

const LIBRARY_SOURCE = {
  booksOf: (page: LibraryBooksPage) => page.items,
  queryKey: bookKeys.lists,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let queuedOnServer: ReadonlySet<string>;
let previewItems: readonly BulkStatusPreviewItem[];
let readingItems: readonly BulkActionItemResult[];
let respondToQueue: () => Promise<Response>;

function BookSelection({ books }: { books: readonly KnownBook[] }) {
  return (
    <SelectionProvider cap={100} unit="books">
      <SelectionModeToggle />
      <LoadedBooks books={books} />
      <BookBulkActions books={books} source={LIBRARY_SOURCE} />
    </SelectionProvider>
  );
}

function checkboxOf({ title }: KnownBook): HTMLElement {
  return screen.getByRole("checkbox", { name: `Вибрати книгу: ${title}` });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function knownBook(id: string, title: string): KnownBook {
  return toKnownBook(makeBookView({ id, title }));
}

function LoadedBooks({ books }: { books: readonly KnownBook[] }) {
  usePublishLoaded({ isTransitioning: false, items: books.map(({ id }) => ({ id })) });
  return books.map(({ id, title }) => (
    <SelectableSurface id={id} key={id} label={`Вибрати книгу: ${title}`} layout="corner">
      {title}
    </SelectableSurface>
  ));
}

function readsOf({ id }: KnownBook) {
  return requests().filter(({ path }) => path === `/api/books/${id}`);
}

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => ({
    body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    path: new URL(String(input), "http://localhost").pathname,
  }));
}

function requestsTo(path: string) {
  return requests().filter((request) => request.path === path);
}

async function selectBooks(books: readonly KnownBook[]) {
  renderWithProviders(<Toaster />);
  const view = renderWithProviders(<BookSelection books={books} />);
  await userEvent.click(screen.getByRole("button", { name: mode.enter }));
  for (const book of books) await userEvent.click(checkboxOf(book));
  return view;
}

function selectionBar() {
  return within(screen.getByRole("region", { hidden: true, name: mode.region }));
}

beforeEach(() => {
  queuedOnServer = new Set();
  previewItems = [];
  readingItems = [{ bookId: DUNE.id, outcome: "succeeded" }];
  respondToQueue = () => Promise.resolve(jsonResponse({ message: "unexpected queue" }, 409));
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname === "/api/profile/settings") {
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    }
    if (pathname === QUEUE_PATH) return respondToQueue();
    if (pathname === PREVIEW_PATH) return Promise.resolve(jsonResponse({ items: previewItems }));
    if (pathname === READING_STATUS_PATH) {
      return Promise.resolve(
        jsonResponse({
          affected: readingItems.filter(({ outcome }) => outcome === "succeeded").length,
          items: readingItems,
        }),
      );
    }
    const book = [DUNE, SOLARIS, WITCHER, ROADSIDE, HYPERION].find(
      ({ id }) => pathname === `/api/books/${id}`,
    );
    if (book !== undefined && (init?.method ?? "GET") === "GET") {
      return Promise.resolve(
        jsonResponse(
          makeBookDetailsView({
            id: book.id,
            isInReadingQueue: queuedOnServer.has(book.id),
            title: book.title,
          }),
        ),
      );
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${pathname}`));
  });
});

afterEach(() => {
  toast.dismiss();
  vi.unstubAllGlobals();
});

describe("BookBulkActions partial result", () => {
  it("keeps skipped and unanswered books selected and lets the settled ones go", async () => {
    respondToQueue = () =>
      Promise.resolve(
        jsonResponse({
          affected: 1,
          items: [
            { bookId: DUNE.id, outcome: "succeeded" },
            { bookId: SOLARIS.id, outcome: "skipped", reasonCode: "already_set" },
            { bookId: WITCHER.id, outcome: "skipped", reasonCode: "unavailable" },
            {
              bookId: ROADSIDE.id,
              detailCode: "not_queueable",
              outcome: "skipped",
              reasonCode: "not_eligible",
            },
          ],
        }),
      );
    await selectBooks([DUNE, SOLARIS, WITCHER, ROADSIDE, HYPERION]);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.addToQueue }));

    expect(await screen.findByText(result.unconfirmedTitle)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Змінено: 1 · Уже виконано: 1 · Пропущено: 1 · Недоступно: 1 · Не підтверджено: 1",
      ),
    ).toBeInTheDocument();
    expect(selectionBar().getByText("Вибрано книг: 2")).toBeInTheDocument();
    for (const book of [DUNE, SOLARIS, WITCHER]) expect(checkboxOf(book)).not.toBeChecked();
    for (const book of [ROADSIDE, HYPERION]) expect(checkboxOf(book)).toBeChecked();
    expect(screen.getByRole("button", { name: mode.done })).toBeInTheDocument();
    expect(readsOf(HYPERION)).toHaveLength(1);
    expect(readsOf(ROADSIDE)).toHaveLength(0);
    expect(requestsTo(QUEUE_PATH)).toHaveLength(1);
  });
});

describe("BookBulkActions status change", () => {
  it("previews and writes one selected book through the bulk endpoints", async () => {
    previewItems = [{ bookId: DUNE.id, impacts: [], status: "ready" }];
    await selectBooks([DUNE]);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.changeReadingStatus }));
    const dialog = within(await screen.findByRole("dialog", { name: readingDialog.title }));
    const apply = dialog.getByRole("button", { name: readingDialog.confirm });
    expect(apply).toBeDisabled();
    await userEvent.click(dialog.getByRole("radio", { name: "Завершено" }));
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);

    expect(await screen.findByText("Статус читання оновлено")).toBeInTheDocument();
    expect(requestsTo(PREVIEW_PATH)).toEqual([
      {
        body: { bookIds: [DUNE.id], kind: "reading", target: "finished" },
        path: PREVIEW_PATH,
      },
    ]);
    expect(requestsTo(READING_STATUS_PATH)).toEqual([
      { body: { bookIds: [DUNE.id], readingStatus: "finished" }, path: READING_STATUS_PATH },
    ]);
    expect(readsOf(DUNE)).toHaveLength(0);
  });

  it("sends the whole frozen target and reports what the server did, not what the preview saw", async () => {
    previewItems = [
      { bookId: DUNE.id, impacts: [], status: "ready" },
      { bookId: SOLARIS.id, status: "already" },
      { bookId: WITCHER.id, detailCode: "ambiguous_cycle", status: "blocked" },
      { bookId: ROADSIDE.id, status: "unavailable" },
    ];
    readingItems = [
      { bookId: DUNE.id, outcome: "skipped", reasonCode: "already_set" },
      { bookId: SOLARIS.id, outcome: "succeeded" },
      {
        bookId: WITCHER.id,
        detailCode: "ambiguous_cycle",
        outcome: "skipped",
        reasonCode: "not_eligible",
      },
      { bookId: ROADSIDE.id, outcome: "succeeded" },
    ];
    const books = [DUNE, SOLARIS, WITCHER, ROADSIDE];
    await selectBooks(books);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.changeReadingStatus }));
    const dialog = within(await screen.findByRole("dialog", { name: readingDialog.title }));
    await userEvent.click(dialog.getByRole("radio", { name: "Завершено" }));
    const apply = dialog.getByRole("button", { name: readingDialog.confirm });
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);

    expect(
      await screen.findByText("Змінено: 2 · Уже виконано: 1 · Пропущено: 1"),
    ).toBeInTheDocument();
    expect(requestsTo(READING_STATUS_PATH).map(({ body }) => body)).toEqual([
      { bookIds: books.map(({ id }) => id), readingStatus: "finished" },
    ]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(selectionBar().getByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(checkboxOf(WITCHER)).toBeChecked();
  });
});

describe("BookBulkActions scope", () => {
  it.each([
    { expectedIds: [DUNE.id, SOLARIS.id], option: "Усі вибрані (2)" },
    { expectedIds: [SOLARIS.id], option: "Лише у поточному наборі (1)" },
  ])("sends only the books of the chosen scope: $option", async ({ expectedIds, option }) => {
    respondToQueue = () =>
      Promise.resolve(
        jsonResponse({
          affected: expectedIds.length,
          items: expectedIds.map((bookId) => ({ bookId, outcome: "succeeded" })),
        }),
      );
    const view = await selectBooks([DUNE, SOLARIS]);
    view.rerender(<BookSelection books={[SOLARIS]} />);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.addToQueue }));

    const dialog = within(await screen.findByRole("dialog", { name: bulk.addToQueue }));
    const apply = dialog.getByRole("button", { name: messages.common.bulkSelection.form.apply });
    for (const radio of dialog.getAllByRole("radio")) expect(radio).not.toBeChecked();
    expect(dialog.getByText(scope.required)).toBeInTheDocument();
    expect(apply).toBeDisabled();

    await userEvent.click(dialog.getByText(option));
    await userEvent.click(apply);

    await waitFor(() =>
      expect(requestsTo(QUEUE_PATH)).toEqual([
        { body: { bookIds: expectedIds }, path: QUEUE_PATH },
      ]),
    );
  });

  it("previews a status only once the scope is chosen", async () => {
    previewItems = [{ bookId: SOLARIS.id, impacts: [], status: "ready" }];
    const view = await selectBooks([DUNE, SOLARIS]);
    view.rerender(<BookSelection books={[SOLARIS]} />);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.changeReadingStatus }));
    const dialog = within(await screen.findByRole("dialog", { name: readingDialog.title }));
    await userEvent.click(dialog.getByRole("radio", { name: "Завершено" }));

    expect(dialog.getByRole("button", { name: readingDialog.confirm })).toBeDisabled();
    expect(requestsTo(PREVIEW_PATH)).toEqual([]);

    await userEvent.click(dialog.getByText("Лише у поточному наборі (1)"));

    await waitFor(() =>
      expect(dialog.getByRole("button", { name: readingDialog.confirm })).toBeEnabled(),
    );
    expect(requestsTo(PREVIEW_PATH).map(({ body }) => body)).toEqual([
      { bookIds: [SOLARIS.id], kind: "reading", target: "finished" },
    ]);
  });
});

describe("BookBulkActions lost response", () => {
  it("proves the queued book on Check status without writing again", async () => {
    respondToQueue = () => Promise.reject(new TypeError("Failed to fetch"));
    await selectBooks([DUNE, SOLARIS]);

    await userEvent.click(selectionBar().getByRole("button", { name: bulk.addToQueue }));

    expect(await screen.findByText(result.unconfirmedTitle)).toBeInTheDocument();
    expect(selectionBar().getByText("Вибрано книг: 2")).toBeInTheDocument();

    queuedOnServer = new Set([DUNE.id]);
    await userEvent.click(screen.getByRole("button", { name: result.review }));
    const dialog = within(await screen.findByRole("dialog", { name: result.title }));
    expect(dialog.getByRole("heading", { name: "Не підтверджено: 2" })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: result.check }));

    expect(await dialog.findByRole("heading", { name: "Не підтверджено: 1" })).toBeInTheDocument();
    expect(dialog.getByText(SOLARIS.title)).toBeInTheDocument();
    expect(dialog.queryByText(DUNE.title)).not.toBeInTheDocument();
    expect(selectionBar().getByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(requestsTo(QUEUE_PATH)).toHaveLength(1);

    queuedOnServer = new Set([DUNE.id, SOLARIS.id]);
    await userEvent.click(dialog.getByRole("button", { name: result.check }));

    await waitFor(() =>
      expect(dialog.queryByRole("button", { name: result.check })).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("region", { hidden: true, name: mode.region }),
    ).not.toBeInTheDocument();
    expect(requestsTo(QUEUE_PATH)).toHaveLength(1);
  });
});
