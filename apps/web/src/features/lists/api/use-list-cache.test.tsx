import type { QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useBulkAddToReadingQueue } from "@/features/books/api/use-book-actions";
import { useChangeReadingStatus } from "@/features/books/api/use-reading-progress";
import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { characterKeys } from "@/features/characters/api/character-keys";
import { genresKeys } from "@/features/genres/api/genres-keys";
import { homeKeys } from "@/features/home/api/home-keys";
import { trashKeys } from "@/features/trash/api/trash-keys";
import { queryClientWrapper, staleFlags, watchedQuery } from "@/test-query-cache";

import { makeCustomListCard } from "../model/lists.fixtures";
import { listKeys } from "./list-keys";
import { useDeleteList } from "./use-delete-list";
import { useListCacheInvalidation } from "./use-list-cache";
import { useRestoreList } from "./use-restore-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const BOOK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const LIST_RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  listId: "list-1",
  purgeAt: "2027-01-18T10:00:00.000Z",
};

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

describe("list changes and the views that show the list", () => {
  it("refreshes the list summary and the home attention block after a rename", async () => {
    const client = new QueryClient();
    const summary = await watchedQuery(client, listKeys.summary);
    const attention = await watchedQuery(client, homeKeys.attention());
    const overview = await watchedQuery(client, listKeys.overview("list-1"));
    const { result } = renderHook(() => useListCacheInvalidation("list-1"), {
      wrapper: queryClientWrapper(client),
    });

    act(() => result.current.listEdited());

    await vi.waitFor(() => expect(summary.queryFn).toHaveBeenCalledTimes(2));
    expect(attention.queryFn).toHaveBeenCalledTimes(2);
    expect(overview.queryFn).toHaveBeenCalledTimes(1);
  });

  it("reads the open lists and the trash once after a deletion and never its preview again", async () => {
    replyWith(LIST_RECEIPT);
    const client = new QueryClient();
    const summary = await watchedQuery(client, listKeys.summary);
    const trash = await watchedQuery(client, trashKeys.summary);
    const preview = await watchedQuery(client, listKeys.deletionPreview("list-1"));
    const detail = await watchedQuery(client, listKeys.detail("list-1"));
    const { result } = renderHook(() => useDeleteList(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync("list-1"));

    expect(summary.queryFn).toHaveBeenCalledTimes(2);
    expect(trash.queryFn).toHaveBeenCalledTimes(2);
    expect(preview.queryFn).toHaveBeenCalledTimes(1);
    expect(detail.queryFn).toHaveBeenCalledTimes(1);
  });

  it("reads the open lists, the home attention block and the trash once after a restore", async () => {
    replyWith(makeCustomListCard());
    const client = new QueryClient();
    const summary = await watchedQuery(client, listKeys.summary);
    const attention = await watchedQuery(client, homeKeys.attention());
    const trash = await watchedQuery(client, trashKeys.summary);
    const { result } = renderHook(() => useRestoreList(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync(LIST_RECEIPT));

    expect(summary.queryFn).toHaveBeenCalledTimes(2);
    expect(attention.queryFn).toHaveBeenCalledTimes(2);
    expect(trash.queryFn).toHaveBeenCalledTimes(2);
  });
});

describe("list mutations and the Genres page", () => {
  it("refreshes Genre analytics after a reading-status change from a list", async () => {
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useChangeReadingStatus(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ id: BOOK_ID, payload: { status: "finished" } }));

    expect(derivedInvalidation(client)).toEqual([true, true, true, true]);
  });

  it("refreshes Genre analytics after queueing list books", async () => {
    replyWith({ affected: 1 });
    const client = seededClient();
    const { result } = renderHook(() => useBulkAddToReadingQueue(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ bookIds: [BOOK_ID], sourceListId: "list-1" }));

    expect(derivedInvalidation(client)).toEqual([true, true, true, true]);
  });
});

describe("list mutations and the pages a book change feeds", () => {
  it("refreshes the reading queue and its summary after queueing list books", async () => {
    const queueKeys = [["/api/reading-queue"], ["/api/reading-queue/summary"]];
    replyWith({ affected: 1 });
    const client = seededClient(queueKeys);
    const { result } = renderHook(() => useBulkAddToReadingQueue(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ bookIds: [BOOK_ID], sourceListId: "list-1" }));

    expect(staleFlags(client, queueKeys)).toEqual([true, true]);
  });

  it("refreshes statistics and goals after a reading-status change from a list", async () => {
    const progressKeys = [
      ["/api/statistics", "overview", { period: "year" }],
      ["/api/goals", "overview"],
    ];
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient(progressKeys);
    const { result } = renderHook(() => useChangeReadingStatus(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ id: BOOK_ID, payload: { status: "finished" } }));

    expect(staleFlags(client, progressKeys)).toEqual([true, true]);
  });

  it("drops the character explore summaries after a reading-status change from a list", async () => {
    const summaryKey = characterKeys.exploreSummary("char-1");
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient([summaryKey]);
    const { result } = renderHook(() => useChangeReadingStatus(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ id: BOOK_ID, payload: { status: "not_started" } }),
    );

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
