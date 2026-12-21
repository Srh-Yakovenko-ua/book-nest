import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";

import {
  makeBookDetailsView,
  makeBookView,
  makeEditGuard,
} from "../components/book-details.fixtures";
import { useBook } from "./use-book";
import { useMarkOwned } from "./use-ownership";
import { useChangeReadingStatus } from "./use-reading-progress";
import { useUnreadBookSave } from "./use-unread-book-save";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const PATHS = {
  detail: `/api/books/${BOOK_ID}`,
  markOwned: `/api/books/${BOOK_ID}/ownership/mark-owned`,
  readingStatus: `/api/books/${BOOK_ID}/reading-status`,
} as const;

const TITLES = {
  authoritative: "Read after both writes",
  opened: "Read before the writes",
  owned: "Answer of the second write",
  reading: "Answer of the first write",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let isReadFailing: boolean;
let ownedWrite: ReturnType<typeof heldResponse>;
let readingWrite: ReturnType<typeof heldResponse>;
let shownTitles: Set<string>;

beforeEach(() => {
  isReadFailing = false;
  ownedWrite = heldResponse();
  readingWrite = heldResponse();
  shownTitles = new Set();
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const path = String(input);
    if (path === PATHS.markOwned) return ownedWrite.response;
    if (path === PATHS.readingStatus) return readingWrite.response;
    if (path !== PATHS.detail) return Promise.reject(new Error(`unexpected fetch: ${path}`));
    if (isReadFailing) return Promise.resolve(new Response("{}", { status: 503 }));
    const title = detailReadCount() === 1 ? TITLES.opened : TITLES.authoritative;
    return Promise.resolve(
      jsonResponse(makeBookDetailsView({ editGuard: makeEditGuard(), id: BOOK_ID, title })),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("two writes of the same book in flight", () => {
  it("reads the book once after the last answer when the answers arrive in reverse order", async () => {
    const { result } = await openBookAndWriteTwice();

    await act(async () => {
      ownedWrite.answer(jsonResponse(makeBookView({ id: BOOK_ID, title: TITLES.owned })));
      await ownedWrite.response;
    });
    await waitFor(() => expect(result.current.markOwned.isSuccess).toBe(true));
    expect(detailReadCount()).toBe(1);

    readingWrite.answer(jsonResponse(makeBookView({ id: BOOK_ID, title: TITLES.reading })));

    await waitFor(() => expect(result.current.book.data?.title).toBe(TITLES.authoritative));
    expect(detailReadCount()).toBe(2);
    expect([...shownTitles]).toEqual([TITLES.opened, TITLES.authoritative]);
  });

  it("shows the last full book when the read after both writes fails, and only reads again", async () => {
    const { result } = await openBookAndWriteTwice();
    const lastRead = result.current.book.data;
    isReadFailing = true;

    ownedWrite.answer(jsonResponse(makeBookView({ id: BOOK_ID, title: TITLES.owned })));
    await waitFor(() => expect(result.current.markOwned.isSuccess).toBe(true));
    readingWrite.answer(jsonResponse(makeBookView({ id: BOOK_ID, title: TITLES.reading })));

    await waitFor(() => expect(result.current.book.isRefetchError).toBe(true));
    expect(result.current.book.data).toEqual(lastRead);
    expect(result.current.book.data?.editGuard).toBeDefined();
    expect(result.current.hasUnreadSave).toBe(true);

    isReadFailing = false;
    void result.current.book.refetch();

    await waitFor(() => expect(result.current.book.data?.title).toBe(TITLES.authoritative));
    expect(result.current.hasUnreadSave).toBe(false);
    expect(writeCount()).toBe(2);
    expect([...shownTitles]).toEqual([TITLES.opened, TITLES.authoritative]);
  });

  it("still reads the book when the last of the two writes fails", async () => {
    const { result } = await openBookAndWriteTwice();

    ownedWrite.answer(jsonResponse(makeBookView({ id: BOOK_ID, title: TITLES.owned })));
    await waitFor(() => expect(result.current.markOwned.isSuccess).toBe(true));
    readingWrite.answer(
      new Response(JSON.stringify({ message: "Validation failed" }), { status: 400 }),
    );

    await waitFor(() => expect(result.current.book.data?.title).toBe(TITLES.authoritative));
    expect(result.current.changeStatus.isError).toBe(true);
    expect(detailReadCount()).toBe(2);
  });
});

function detailReadCount(): number {
  return fetchMock.mock.calls.filter(([input]) => String(input) === PATHS.detail).length;
}

function heldResponse() {
  let answer: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  return { answer: (body: Response) => answer(body), response };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

async function openBookAndWriteTwice() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  const view = renderHook(
    () => {
      const book = useBook(BOOK_ID);
      if (book.data !== undefined) shownTitles.add(book.data.title);
      const hasUnreadSave = useUnreadBookSave({ bookId: BOOK_ID, read: book });
      return {
        book,
        changeStatus: useChangeReadingStatus(),
        hasUnreadSave,
        markOwned: useMarkOwned(),
      };
    },
    { wrapper: queryClientWrapper(client) },
  );
  await waitFor(() => expect(view.result.current.book.isSuccess).toBe(true));

  act(() => {
    view.result.current.changeStatus.mutate({ id: BOOK_ID, payload: { status: "reading" } });
    view.result.current.markOwned.mutate(BOOK_ID);
  });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

  return view;
}

function writeCount(): number {
  return fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET").length;
}
