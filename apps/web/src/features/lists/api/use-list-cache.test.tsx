import type { QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { characterKeys } from "@/features/characters/api/character-keys";
import { genresKeys } from "@/features/genres/api/genres-keys";
import { queryClientWrapper, staleFlags } from "@/test-query-cache";

import { useSetListBookReadingStatus } from "./use-list-book-actions";
import { useBulkAddListBooksToQueue } from "./use-list-bulk";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const LIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const GENRE_DERIVED_KEYS = [
  genresKeys.stats({ filter: "all", sort: "books_count_desc" }),
  genresKeys.facets({}),
  genresKeys.summary,
  genresKeys.overview,
] as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("list mutations and the Genres page", () => {
  it("refreshes Genre analytics after a reading-status change from a list", async () => {
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useSetListBookReadingStatus(LIST_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ bookId: BOOK_ID, readingStatus: "finished" }));

    expect(derivedInvalidation(client)).toEqual([true, true, true, true]);
  });

  it("refreshes Genre analytics after queueing list books", async () => {
    replyWith({ affected: 1 });
    const client = seededClient();
    const { result } = renderHook(() => useBulkAddListBooksToQueue(LIST_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync([BOOK_ID]));

    expect(derivedInvalidation(client)).toEqual([true, true, true, true]);
  });
});

describe("list mutations and the pages a book change feeds", () => {
  it("refreshes the reading queue and its summary after queueing list books", async () => {
    const queueKeys = [["/api/reading-queue"], ["/api/reading-queue/summary"]];
    replyWith({ affected: 1 });
    const client = seededClient(queueKeys);
    const { result } = renderHook(() => useBulkAddListBooksToQueue(LIST_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync([BOOK_ID]));

    expect(staleFlags(client, queueKeys)).toEqual([true, true]);
  });

  it("refreshes statistics and goals after a reading-status change from a list", async () => {
    const progressKeys = [
      ["/api/statistics", "overview", { period: "year" }],
      ["/api/goals", "overview"],
    ];
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient(progressKeys);
    const { result } = renderHook(() => useSetListBookReadingStatus(LIST_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ bookId: BOOK_ID, readingStatus: "finished" }));

    expect(staleFlags(client, progressKeys)).toEqual([true, true]);
  });

  it("drops the character explore summaries after a reading-status change from a list", async () => {
    const summaryKey = characterKeys.exploreSummary("char-1");
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient([summaryKey]);
    const { result } = renderHook(() => useSetListBookReadingStatus(LIST_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ bookId: BOOK_ID, readingStatus: "not_started" }));

    expect(client.getQueryData(summaryKey)).toBeUndefined();
  });
});

function derivedInvalidation(client: QueryClient): boolean[] {
  return GENRE_DERIVED_KEYS.map((key) => client.getQueryState(key)?.isInvalidated ?? false);
}

function replyWith(body: unknown) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    ),
  );
}

function seededClient(extraKeys: readonly QueryKey[] = []): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of [...GENRE_DERIVED_KEYS, ...extraKeys]) client.setQueryData(key, {});
  return client;
}
