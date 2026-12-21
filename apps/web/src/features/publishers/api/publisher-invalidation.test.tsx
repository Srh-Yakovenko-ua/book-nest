import { QueryClient } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDeleteStoreLink } from "@/features/books-to-buy/api/use-store-links";
import { useDeleteBook, useToggleFavorite } from "@/features/books/api/use-book-actions";
import { useChangeReadingStatus } from "@/features/books/api/use-reading-progress";
import { useUpdateBook } from "@/features/books/api/use-update-book";
import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { seriesKeys } from "@/features/series/api/series-keys";
import { useDeleteSeries } from "@/features/series/api/use-delete-series";
import { statisticsKeys } from "@/features/statistics/api/statistics-keys";
import { queryClientWrapper } from "@/test-query-cache";

import { makePublisherDetail } from "../model/publisher.fixtures";
import { matchesPublisherCatalogKey, publisherKeys } from "./publisher-keys";
import { useMergePublisher } from "./use-merge-publisher";
import { useUpdatePublisher } from "./use-update-publisher";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const CACHE_KEYS = {
  detail: publisherKeys.detail("publisher-1"),
  generated: ["/api/publishers/library/summary"],
  picker: publisherKeys.picker.search("viv", "uk"),
  quickCounts: publisherKeys.quickCounts({ search: "viv" }),
} as const;

const IDENTITY_DEPENDENT_KEYS = {
  series: seriesKeys.overview,
  seriesSearch: seriesKeys.search({ authorIds: [], search: "viv" }),
  statistics: statisticsKeys.readingDay("2026-03-14"),
} as const;

const MERGE_TARGET_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function isInvalidated(client: QueryClient, key: readonly unknown[]): boolean {
  return client.getQueryState(key)?.isInvalidated === true;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function seededClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  for (const key of Object.values(CACHE_KEYS)) client.setQueryData(key, { marker: key });
  return client;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("matchesPublisherCatalogKey", () => {
  it("matches every /api/publishers catalog key", () => {
    const keys = [CACHE_KEYS.detail, CACHE_KEYS.generated, CACHE_KEYS.quickCounts];

    expect(keys.map((queryKey) => matchesPublisherCatalogKey({ queryKey }))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("skips the publisher picker", () => {
    expect(matchesPublisherCatalogKey({ queryKey: CACHE_KEYS.picker })).toBe(false);
  });
});

describe("publisher cache freshness after related mutations", () => {
  it("invalidates publishers after a reading-status change", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeBookView()));
    const client = seededClient();

    const { result } = renderHook(() => useChangeReadingStatus(), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ id: makeBookView().id, payload: { status: "finished" } });

    await waitFor(() => expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(true));
    expect(isInvalidated(client, CACHE_KEYS.quickCounts)).toBe(true);
  });

  it("invalidates publishers after a book update", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeBookView()));
    const client = seededClient();

    const { result } = renderHook(() => useUpdateBook(makeBookView().id), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ expectedEdit: { title: "title-v1" }, publisherId: MERGE_TARGET_ID });

    await waitFor(() => expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(true));
  });

  it("leaves the publisher detail alone after only the book title changes", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeBookView()));
    const client = seededClient();

    const { result } = renderHook(() => useUpdateBook(makeBookView().id), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ expectedEdit: { title: "title-v1" }, title: "Renamed" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(false);
  });

  it("invalidates publishers after a book delete", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        bookId: makeBookView().id,
        deletedAt: "2026-12-19T10:00:00.000Z",
        purgeAt: "2027-01-18T10:00:00.000Z",
      }),
    );
    const client = seededClient();

    const { result } = renderHook(() => useDeleteBook(), { wrapper: queryClientWrapper(client) });
    result.current.mutate(makeBookView().id);

    await waitFor(() => expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(true));
  });

  it("invalidates publishers after a store link is removed", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        bookId: makeBookView().id,
        generation: 1,
        linkId: "link-1",
        payload: { currency: "UAH", price: 320, storeName: "Yakaboo", url: "https://yakaboo.ua" },
      }),
    );
    const client = seededClient();

    const { result } = renderHook(() => useDeleteStoreLink(), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ bookId: makeBookView().id, linkId: "link-1" });

    await waitFor(() => expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(true));
  });

  it("invalidates publishers after a series is deleted", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        deletedAt: "2026-12-19T10:00:00.000Z",
        purgeAt: "2027-01-18T10:00:00.000Z",
        seriesId: "series-1",
      }),
    );
    const client = seededClient();

    const { result } = renderHook(() => useDeleteSeries("series-1"), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate();

    await waitFor(() => expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(true));
  });

  it("leaves publishers fresh after a favorite toggle", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeBookView()));
    const client = seededClient();

    const { result } = renderHook(() => useToggleFavorite(), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ id: makeBookView().id, isFavorite: true });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(false);
  });
});

describe("statistics and series freshness after a publisher identity change", () => {
  it("invalidates statistics after a publisher rename", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makePublisherDetail({ name: "Vivat Plus" })));
    const client = identitySeededClient();

    const { result } = renderHook(() => useUpdatePublisher("publisher-1"), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ name: "Vivat Plus" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isInvalidated(client, IDENTITY_DEPENDENT_KEYS.statistics)).toBe(true);
  });

  it("invalidates statistics after a publisher merge", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ movedBooksCount: 2, targetPublisherId: MERGE_TARGET_ID }),
    );
    const client = identitySeededClient();

    const { result } = renderHook(() => useMergePublisher("publisher-1"), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ targetPublisherId: MERGE_TARGET_ID });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isInvalidated(client, IDENTITY_DEPENDENT_KEYS.statistics)).toBe(true);
  });

  it("invalidates series after a publisher merge", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ movedBooksCount: 2, targetPublisherId: MERGE_TARGET_ID }),
    );
    const client = identitySeededClient();

    const { result } = renderHook(() => useMergePublisher("publisher-1"), {
      wrapper: queryClientWrapper(client),
    });
    result.current.mutate({ targetPublisherId: MERGE_TARGET_ID });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isInvalidated(client, IDENTITY_DEPENDENT_KEYS.series)).toBe(true);
  });

  it("writes the updated publisher to its detail and keeps that detail fresh", async () => {
    const renamed = makePublisherDetail({ name: "Vivat Plus" });
    fetchMock.mockResolvedValue(jsonResponse(renamed));
    const client = identitySeededClient();

    const { result } = renderHook(() => useUpdatePublisher("publisher-1"), {
      wrapper: queryClientWrapper(client),
    });
    await act(() => result.current.mutateAsync({ name: "Vivat Plus" }));

    expect(client.getQueryData(CACHE_KEYS.detail)).toEqual(renamed);
    expect(isInvalidated(client, CACHE_KEYS.detail)).toBe(false);
  });

  it("invalidates statistics and the series search after a publisher update", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makePublisherDetail({ name: "Vivat Plus" })));
    const client = identitySeededClient();

    const { result } = renderHook(() => useUpdatePublisher("publisher-1"), {
      wrapper: queryClientWrapper(client),
    });
    await act(() => result.current.mutateAsync({ name: "Vivat Plus" }));

    expect(isInvalidated(client, IDENTITY_DEPENDENT_KEYS.statistics)).toBe(true);
    expect(isInvalidated(client, IDENTITY_DEPENDENT_KEYS.seriesSearch)).toBe(true);
  });
});

function identitySeededClient(): QueryClient {
  const client = seededClient();
  for (const key of Object.values(IDENTITY_DEPENDENT_KEYS)) {
    client.setQueryData(key, { marker: key });
  }
  return client;
}
