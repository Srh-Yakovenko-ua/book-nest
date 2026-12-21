import type { UpdateBookInput } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { genresKeys } from "@/features/genres/api/genres-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { quoteKeys } from "@/features/quotes/api/quote-keys";
import { timelineKeys } from "@/features/timeline/api/timeline-keys";
import { queryClientWrapper, seededClient, staleFlags } from "@/test-query-cache";

import {
  makeBookDetailsView,
  makeBookView,
  makeEditGuard,
} from "../components/book-details.fixtures";
import { isBookEditConflict } from "../model/book-edit-conflict";
import { bookKeys } from "./book-keys";
import { useFreshBookEdit, useUpdateBook } from "./use-update-book";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const READER_SOURCE_KEYS = [
  timelineKeys.summary(BOOK_ID),
  quoteKeys.overview,
  notesKeys.bookOverview(),
  ["/api/characters", "roster", BOOK_ID],
  ["/api/series", "characters", "series-1", { contextBookId: BOOK_ID }],
] as const satisfies readonly QueryKey[];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(makeBookView({ id: BOOK_ID })), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function saveBook(input: UpdateBookInput, { fails = false } = {}) {
  const client = seededClient(READER_SOURCE_KEYS);
  const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
    wrapper: queryClientWrapper(client),
  });

  await act(async () => {
    const saving = result.current.mutateAsync({ ...input, expectedEdit: {} });
    await (fails ? expect(saving).rejects.toThrow() : saving);
  });

  return READER_SOURCE_KEYS.map((key) => client.getQueryData(key));
}

describe("useUpdateBook after a refusal", () => {
  it("keeps the loaded book, because nothing was saved", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ message: "Bad request" }), { status: 400 })),
    );
    const client = seededClient([bookKeys.detail(BOOK_ID)]);
    const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ expectedEdit: {}, title: "Dune" }).catch(() => undefined),
    );

    expect(client.getQueryState(bookKeys.detail(BOOK_ID))?.isInvalidated).toBe(false);
  });
});

describe("useFreshBookEdit", () => {
  it("sends nothing when the book no longer matches what the reader saw", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify(makeBookDetailsView({ editGuard: makeEditGuard(), id: BOOK_ID })),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      ),
    );
    const { result } = renderHook(
      () => useFreshBookEdit({ id: BOOK_ID, isAsShown: (book) => book.series !== null }),
      { wrapper: queryClientWrapper(seededClient([])) },
    );

    let failure: unknown;
    await act(async () => {
      failure = await result.current.mutateAsync({ bookType: "solo" }).catch((error) => error);
    });

    expect(isBookEditConflict(failure)).toBe(true);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toEqual([]);
  });
});

describe("useUpdateBook and the views that only count books", () => {
  const COUNTING_KEYS = [
    genresKeys.recent,
    ["/api/publishers", "list", {}],
    bookKeys.readingHistory(BOOK_ID, { page: 1 }),
  ] as const satisfies readonly QueryKey[];

  async function staleAfterSaving(input: UpdateBookInput) {
    const client = seededClient([bookKeys.detail(BOOK_ID), quoteKeys.overview, ...COUNTING_KEYS]);
    const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
      wrapper: queryClientWrapper(client),
    });
    await act(() => result.current.mutateAsync({ ...input, expectedEdit: {} }));
    return staleFlags(client, [bookKeys.detail(BOOK_ID), quoteKeys.overview, ...COUNTING_KEYS]);
  }

  it("leaves them alone when only the title changed", async () => {
    expect(await staleAfterSaving({ title: "Dune" })).toEqual([true, true, false, false, false]);
  });

  it.each<[string, UpdateBookInput]>([
    ["the genres", { genres: ["cozy-fantasy"], title: "Dune" }],
    ["the publisher", { publisherId: null }],
    ["the favorite mark", { isFavorite: true, title: "Dune" }],
  ])("refreshes them when %s changed too", async (_, input) => {
    expect(await staleAfterSaving(input)).toEqual([true, true, true, true, true]);
  });
});

describe("useUpdateBook reader sources", () => {
  it.each<[string, UpdateBookInput]>([
    ["the reading status", { readingStatus: "finished" }],
    ["the reading progress", { readingProgress: { currentPage: 120 } }],
  ])("drops the story-context views when %s changes", async (_, input) => {
    expect(await saveBook(input)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it.each<[string, UpdateBookInput]>([
    ["another series", { seriesId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }],
    ["a new series", { newSeries: { genres: [], name: "Dune", status: "unknown" } }],
    ["another volume number", { partNumber: 2 }],
    ["no series at all", { bookType: "solo" }],
  ])("drops the characters of a series when the book gets %s", async (_, input) => {
    expect(await saveBook(input)).toEqual([{}, {}, {}, {}, undefined]);
  });

  it("drops the story-context views when the answer to a progress save is lost", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));

    expect(await saveBook({ readingStatus: "finished" }, { fails: true })).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("keeps the story-context views when the server refuses the save", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "Bad request" }), {
          headers: { "Content-Type": "application/json" },
          status: 400,
        }),
      ),
    );

    expect(await saveBook({ readingStatus: "finished" }, { fails: true })).toEqual([
      {},
      {},
      {},
      {},
      {},
    ]);
  });

  it.each<[string, UpdateBookInput]>([
    ["the genres", { genres: ["fantasy"] }],
    ["the tags", { tags: ["favourite"] }],
  ])("keeps the story-context views when only %s change", async (_, input) => {
    expect(await saveBook(input)).toEqual([{}, {}, {}, {}, {}]);
  });
});
