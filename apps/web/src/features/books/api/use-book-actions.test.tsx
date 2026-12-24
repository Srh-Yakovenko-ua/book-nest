import { BulkRestoreInputSchema } from "@app/shared";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listKeys } from "@/features/lists/api/list-keys";
import { makeCustomListDetail, makeListBookView } from "@/features/lists/model/lists.fixtures";
import { registerAuthBridge, SessionSupersededError } from "@/lib/auth-bridge";
import { RetiredEntityError } from "@/lib/retired-entity-error";
import { queryClientWrapper, watchedQuery } from "@/test-query-cache";

import { makeBookDetailsView, makeBookView } from "../components/book-details.fixtures";
import { bookChangeEffects } from "./book-change-effects";
import { bookKeys } from "./book-keys";
import { useBook } from "./use-book";
import { useDeleteBook, useRestoreBooks, useToggleFavorite } from "./use-book-actions";
import { LIBRARY_BOOKS_RETENTION } from "./use-books";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_PATH = `/api/books/${BOOK_ID}`;
const BOOK_TITLE = "The Last Wish";
const DELETION_RECEIPT = {
  bookId: BOOK_ID,
  deletedAt: "2026-12-19T10:00:00.000Z",
  purgeAt: "2027-01-18T10:00:00.000Z",
};
const OTHER_BOOK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER_BOOK_PATH = `/api/books/${OTHER_BOOK_ID}`;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useRestoreBooks", () => {
  const receipts = Array.from({ length: 45 }, (_, index) => ({
    bookId: `${BOOK_ID.slice(0, -2)}${String(index).padStart(2, "0")}`,
    expectedDeletedAt: DELETION_RECEIPT.deletedAt,
  }));

  function chunkSizes(): number[] {
    return fetchMock.mock.calls.map(([, init]) => receiptsIn(init).length);
  }

  function receiptsIn(init: RequestInit | undefined) {
    return BulkRestoreInputSchema.parse(JSON.parse(String(init?.body))).receipts;
  }

  function restoredReply(init: RequestInit | undefined): Response {
    const items = receiptsIn(init).map(({ bookId }) => ({ bookId, status: "restored" }));
    return jsonResponse({ affected: items.length, items });
  }

  function renderRestore() {
    return renderHook(() => useRestoreBooks(), { wrapper: queryClientWrapper(new QueryClient()) });
  }

  it("restores 45 books in three consecutive requests and refreshes the cache once", async () => {
    const booksChanged = vi.spyOn(bookChangeEffects, "booksChanged");
    const inFlight = { current: 0, peak: 0 };
    fetchMock.mockImplementation(async (_input, init) => {
      inFlight.current += 1;
      inFlight.peak = Math.max(inFlight.peak, inFlight.current);
      await Promise.resolve();
      inFlight.current -= 1;
      return restoredReply(init);
    });
    const { result } = renderRestore();

    const items = await act(() => result.current.mutateAsync(receipts));

    expect(chunkSizes()).toEqual([20, 20, 5]);
    expect(inFlight.peak).toBe(1);
    expect(items.map(({ outcome }) => outcome)).toEqual(receipts.map(() => "changed"));
    expect(booksChanged).toHaveBeenCalledTimes(1);
    booksChanged.mockRestore();
  });

  it.each([
    [
      "a lost response",
      () => Promise.reject<Response>(new TypeError("Failed to fetch")),
      { outcome: "unknown", proof: "unconfirmed" },
    ],
    [
      "a throttled request",
      () => Promise.resolve(jsonResponse({ message: "Too many requests" }, 429)),
      { isRetryable: true, outcome: "failed", proof: "response" },
    ],
  ])("keeps the proven books and stops after %s", async (_label, secondReply, interrupted) => {
    fetchMock.mockImplementation((_input, init) =>
      fetchMock.mock.calls.length === 2 ? secondReply() : Promise.resolve(restoredReply(init)),
    );
    const { result } = renderRestore();

    const items = await act(() => result.current.mutateAsync(receipts));

    expect(chunkSizes()).toEqual([20, 20]);
    expect(items).toEqual(
      receipts.map(({ bookId }, index) => {
        if (index < 20) return { id: bookId, outcome: "changed", proof: "response" };
        if (index < 40) return { id: bookId, ...interrupted };
        return { id: bookId, isRetryable: true, outcome: "failed", proof: "not-attempted" };
      }),
    );
  });

  it("sends no further batch once another session has started", async () => {
    const session = { generation: 1 };
    registerAuthBridge({
      getAccessToken: () => "token",
      getGeneration: () => session.generation,
      getUserId: () => "reader-1",
      refresh: () => Promise.resolve("token"),
    });
    fetchMock.mockImplementation((_input, init) => {
      session.generation = 2;
      return Promise.resolve(restoredReply(init));
    });
    const { result } = renderRestore();
    let failure: unknown;

    await act(() =>
      result.current.mutateAsync(receipts).catch((error: unknown) => {
        failure = error;
      }),
    );

    expect(failure).toBeInstanceOf(SessionSupersededError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("useToggleFavorite", () => {
  it("keeps the cached notes and quotes counts when it flips the favorite on the detail", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const cachedDetail = makeBookDetailsView({
      id: BOOK_ID,
      isFavorite: false,
      notesCount: 5,
      quotesCount: 8,
    });
    client.setQueryData(bookKeys.detail(BOOK_ID), cachedDetail);
    fetchMock.mockResolvedValue(jsonResponse(makeBookView({ id: BOOK_ID, isFavorite: true })));
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ id: BOOK_ID, isFavorite: true }));

    expect(client.getQueryData(bookKeys.detail(BOOK_ID))).toEqual({
      ...cachedDetail,
      isFavorite: true,
    });
  });

  it("rolls back only the failed book in a cached list while another book's change succeeds", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const listKey = bookKeys.list({}, LIBRARY_BOOKS_RETENTION.paged);
    client.setQueryData(listKey, {
      pageParams: [1],
      pages: [
        {
          items: [
            makeBookView({ id: BOOK_ID, isFavorite: false }),
            makeBookView({ id: OTHER_BOOK_ID, isFavorite: false }),
          ],
          page: 1,
          pagesCount: 1,
          pageSize: 20,
          totalCount: 2,
        },
      ],
    });
    let failFirstChange: () => void = () => undefined;
    const firstChangeResponse = new Promise<Response>((resolve) => {
      failFirstChange = () =>
        resolve(new Response(JSON.stringify({ message: "Bad request" }), { status: 400 }));
    });
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes(BOOK_PATH)) return firstChangeResponse;
      if (url.includes(OTHER_BOOK_PATH)) {
        return Promise.resolve(jsonResponse(makeBookView({ id: OTHER_BOOK_ID, isFavorite: true })));
      }
      return Promise.reject(new Error(`unexpected fetch: ${url}`));
    });
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });

    let firstChange: Promise<unknown> = Promise.resolve();
    act(() => {
      firstChange = result.current
        .mutateAsync({ id: BOOK_ID, isFavorite: true })
        .catch(() => undefined);
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(() => result.current.mutateAsync({ id: OTHER_BOOK_ID, isFavorite: true }));
    failFirstChange();
    await act(() => firstChange);

    expect(client.getQueryData(listKey)).toMatchObject({
      pages: [
        {
          items: [
            { id: BOOK_ID, isFavorite: false },
            { id: OTHER_BOOK_ID, isFavorite: true },
          ],
        },
      ],
    });
  });

  it("does not undo a change whose answer was lost", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    client.setQueryData(
      bookKeys.detail(BOOK_ID),
      makeBookDetailsView({ id: BOOK_ID, isFavorite: false }),
    );
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ id: BOOK_ID, isFavorite: true }).catch(() => undefined),
    );

    expect(client.getQueryData(bookKeys.detail(BOOK_ID))).toMatchObject({ isFavorite: true });
    expect(client.getQueryState(bookKeys.detail(BOOK_ID))?.isInvalidated).toBe(true);
  });

  it("sends one change when the same control is pressed twice at once", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeBookView({ id: BOOK_ID, isFavorite: true }))),
    );
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(new QueryClient()),
    });

    act(() => {
      result.current.mutate({ id: BOOK_ID, isFavorite: true });
      result.current.mutate({ id: BOOK_ID, isFavorite: true });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(favoriteChanges()).toEqual([{ isFavorite: true }]);
  });

  it("ignores a second surface of the same book while the first one is saving", async () => {
    const change = heldResponse();
    fetchMock.mockImplementation(() => change.response);
    const { result } = renderHook(
      () => ({ card: useToggleFavorite(), page: useToggleFavorite() }),
      { wrapper: queryClientWrapper(new QueryClient()) },
    );

    act(() => result.current.card.mutate({ id: BOOK_ID, isFavorite: true }));
    act(() => result.current.page.mutate({ id: BOOK_ID, isFavorite: false }));

    expect(result.current.page.isBookPending(BOOK_ID)).toBe(true);
    expect(result.current.page.isBookPending(OTHER_BOOK_ID)).toBe(false);
    change.answer(jsonResponse(makeBookView({ id: BOOK_ID, isFavorite: true })));
    await waitFor(() => expect(result.current.card.isSuccess).toBe(true));
    expect(result.current.page.isBookPending(BOOK_ID)).toBe(false);
    expect(favoriteChanges()).toEqual([{ isFavorite: true }]);
  });

  it("reverts only the favorite of the failed book and keeps what arrived meanwhile", async () => {
    const client = new QueryClient();
    const detailKey = bookKeys.detail(BOOK_ID);
    const cachedDetail = makeBookDetailsView({ id: BOOK_ID, isFavorite: false, notesCount: 5 });
    client.setQueryData(detailKey, cachedDetail);
    const change = heldResponse();
    fetchMock.mockImplementation(() => change.response);
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });

    act(() => result.current.mutate({ id: BOOK_ID, isFavorite: true }));
    await waitFor(() => expect(client.getQueryData(detailKey)).toMatchObject({ isFavorite: true }));
    client.setQueryData(detailKey, { ...cachedDetail, isFavorite: true, notesCount: 6 });
    change.answer(new Response(JSON.stringify({ message: "Bad request" }), { status: 400 }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(detailKey)).toEqual({ ...cachedDetail, notesCount: 6 });
  });

  it("shows the change on the cards of a custom list at once", async () => {
    const client = new QueryClient();
    const listKey = listKeys.detail("list-1");
    const items = [BOOK_ID, OTHER_BOOK_ID].map((id) => makeListBookView({ id, isFavorite: false }));
    client.setQueryData(listKey, {
      pageParams: [1],
      pages: [makeCustomListDetail({ books: { items } })],
    });
    const change = heldResponse();
    fetchMock.mockImplementation(() => change.response);
    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });

    act(() => result.current.mutate({ id: BOOK_ID, isFavorite: true }));

    await waitFor(() =>
      expect(client.getQueryData(listKey)).toMatchObject({
        pages: [
          {
            books: {
              items: [
                { id: BOOK_ID, isFavorite: true },
                { id: OTHER_BOOK_ID, isFavorite: false },
              ],
            },
          },
        ],
      }),
    );
    change.answer(jsonResponse(makeBookView({ id: BOOK_ID, isFavorite: true })));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("ignores a book read that started before the change and answers after it", async () => {
    let isFavorite = false;
    let readCount = 0;
    const lateRead = heldResponse();
    fetchMock.mockImplementation((_input, init) => {
      if (init?.method === "PATCH") {
        isFavorite = true;
        return Promise.resolve(jsonResponse(makeBookView({ id: BOOK_ID, isFavorite })));
      }
      readCount += 1;
      return readCount === 2
        ? lateRead.response
        : Promise.resolve(jsonResponse(makeBookDetailsView({ id: BOOK_ID, isFavorite })));
    });
    const client = new QueryClient();
    const { result } = renderHook(
      () => ({ book: useBook(BOOK_ID), toggleFavorite: useToggleFavorite() }),
      { wrapper: queryClientWrapper(client) },
    );
    await waitFor(() => expect(result.current.book.isSuccess).toBe(true));
    act(() => void client.invalidateQueries({ queryKey: bookKeys.detail(BOOK_ID) }));
    await waitFor(() => expect(readCount).toBe(2));

    await act(() => result.current.toggleFavorite.mutateAsync({ id: BOOK_ID, isFavorite: true }));
    lateRead.answer(jsonResponse(makeBookDetailsView({ id: BOOK_ID, isFavorite: false })));

    await waitFor(() => expect(result.current.book.isFetching).toBe(false));
    expect(result.current.book.data?.isFavorite).toBe(true);
    expect(readCount).toBe(3);
  });
});

describe("useDeleteBook from the book's own detail page", () => {
  it("does not request the deleted book again", async () => {
    const { result } = await openBookThenDeleteIt();

    await waitFor(() => expect(result.current.book.isFetching).toBe(false));
    expect(bookDetailRequestCount()).toBe(1);
  });

  it("reports the open book as no longer available", async () => {
    const { result } = await openBookThenDeleteIt();

    await waitFor(() => expect(result.current.book.error).toBeInstanceOf(RetiredEntityError));
    expect(result.current.book.data).toBeUndefined();
  });

  it("does not bring the deleted book back from the cache when its page opens again", async () => {
    const { client, unmount } = await openBookThenDeleteIt();
    unmount();

    const { result } = renderHook(() => useBook(BOOK_ID), { wrapper: queryClientWrapper(client) });

    expect(result.current.data).toBeUndefined();
  });

  it("loads the open book again once the deletion is undone", async () => {
    const { client, result } = await openBookThenDeleteIt();
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeBookDetailsView({ id: BOOK_ID, title: BOOK_TITLE }))),
    );

    await act(() => bookChangeEffects.booksChanged(client, { changes: ["restored"] }));

    await waitFor(() => expect(result.current.book.data).toMatchObject({ title: BOOK_TITLE }));
    expect(bookDetailRequestCount()).toBe(2);
  });

  it("does not ask for the delete preview again after the deletion", async () => {
    fetchMock.mockResolvedValue(jsonResponse(DELETION_RECEIPT));
    const client = new QueryClient();
    const preview = await watchedQuery(client, bookKeys.deletePreview([BOOK_ID]));
    const library = await watchedQuery(client, bookKeys.list({}, LIBRARY_BOOKS_RETENTION.paged));
    const { result } = renderHook(() => useDeleteBook(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync(BOOK_ID));

    expect(library.queryFn).toHaveBeenCalledTimes(2);
    expect(preview.queryFn).toHaveBeenCalledTimes(1);
    library.unsubscribe();
    preview.unsubscribe();
  });
});

function bookDetailRequestCount(): number {
  return fetchMock.mock.calls.filter(
    ([input, init]) => String(input).includes(BOOK_PATH) && (init?.method ?? "GET") === "GET",
  ).length;
}

function favoriteChanges(): unknown[] {
  return fetchMock.mock.calls.flatMap(([, init]) =>
    init?.method === "PATCH" ? [JSON.parse(String(init.body))] : [],
  );
}

function heldResponse() {
  let answer: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  return { answer: (body: Response) => answer(body), response };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openBookThenDeleteIt() {
  let isDeleted = false;
  fetchMock.mockImplementation((input, init) => {
    if (!String(input).includes(BOOK_PATH)) {
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    }
    if (init?.method === "DELETE") {
      isDeleted = true;
      return Promise.resolve(jsonResponse(DELETION_RECEIPT));
    }
    if (isDeleted) {
      return Promise.resolve(
        new Response(JSON.stringify({ message: "Book not found" }), { status: 404 }),
      );
    }
    return Promise.resolve(jsonResponse(makeBookDetailsView({ id: BOOK_ID, title: BOOK_TITLE })));
  });
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const view = renderHook(() => ({ book: useBook(BOOK_ID), deleteBook: useDeleteBook() }), {
    wrapper: queryClientWrapper(client),
  });
  await waitFor(() => expect(view.result.current.book.isSuccess).toBe(true));

  await act(() => view.result.current.deleteBook.mutateAsync(BOOK_ID));
  await waitFor(() => expect(view.result.current.deleteBook.isSuccess).toBe(true));

  return { ...view, client };
}
