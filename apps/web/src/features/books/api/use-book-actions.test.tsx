import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";

import { makeBookDetailsView, makeBookView } from "../components/book-details.fixtures";
import { bookKeys } from "./book-keys";
import { useBook } from "./use-book";
import { useDeleteBook, useToggleFavorite } from "./use-book-actions";
import { LIBRARY_BOOKS_RETENTION } from "./use-books";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_PATH = `/api/books/${BOOK_ID}`;
const BOOK_TITLE = "The Last Wish";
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
        resolve(
          new Response(JSON.stringify({ message: "Internal server error" }), { status: 500 }),
        );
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
});

describe("useDeleteBook from the book's own detail page", () => {
  it("does not request the deleted book again", async () => {
    const { result } = await openBookThenDeleteIt();

    await waitFor(() => expect(result.current.book.isFetching).toBe(false));
    expect(bookDetailRequestCount()).toBe(1);
  });

  it("keeps showing the book it just deleted", async () => {
    const { result } = await openBookThenDeleteIt();

    expect(result.current.book.data).toMatchObject({ id: BOOK_ID, title: BOOK_TITLE });
  });
});

function bookDetailRequestCount(): number {
  return fetchMock.mock.calls.filter(
    ([input, init]) => String(input).includes(BOOK_PATH) && (init?.method ?? "GET") === "GET",
  ).length;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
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
      return Promise.resolve(
        jsonResponse({
          bookId: BOOK_ID,
          deletedAt: "2026-12-19T10:00:00.000Z",
          purgeAt: "2027-01-18T10:00:00.000Z",
        }),
      );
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

  return view;
}
