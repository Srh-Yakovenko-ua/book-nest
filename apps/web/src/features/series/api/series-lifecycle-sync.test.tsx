import type { QueryKey } from "@tanstack/react-query";

import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { LIBRARY_BOOKS_RETENTION } from "@/features/books/api/use-books";
import { homeKeys } from "@/features/home/api/home-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { trashKeys } from "@/features/trash/api/trash-keys";
import { queryClientWrapper, watchedQuery } from "@/test-query-cache";

import { makeSeriesDetailsView, makeSeriesView } from "../model/series.fixtures";
import { seriesKeys } from "./series-keys";
import { useDeleteSeries } from "./use-delete-series";
import { useRestoreSeries } from "./use-restore-series";
import { useUpdateSeries } from "./use-update-series";

const SERIES_ID = "6c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

const RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  purgeAt: "2027-01-18T10:00:00.000Z",
  seriesId: SERIES_ID,
};

const OPEN_VIEWS = [
  seriesKeys.overview,
  bookKeys.list({}, LIBRARY_BOOKS_RETENTION.paged),
  homeKeys.reading(),
  notesKeys.archivePart("series", "overview"),
] as const satisfies readonly QueryKey[];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("series changes and the views that are open", () => {
  it("reads every open view and the trash once after a restore", async () => {
    replyWith(makeSeriesDetailsView({ id: SERIES_ID }));
    const { client, readCounts } = await openViews([...OPEN_VIEWS, trashKeys.summary]);
    const { result } = renderHook(() => useRestoreSeries(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync(RECEIPT));

    expect(readCounts()).toEqual([2, 2, 2, 2, 2]);
  });

  it("reads every open view once after an edit and leaves the trash alone", async () => {
    replyWith(makeSeriesView({ id: SERIES_ID }));
    const { client, readCounts } = await openViews([...OPEN_VIEWS, trashKeys.summary]);
    const { result } = renderHook(() => useUpdateSeries(SERIES_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ name: "Відьмак" }));

    expect(readCounts()).toEqual([2, 2, 2, 2, 1]);
  });

  it("reads every open view once after a deletion and never the deleted series itself", async () => {
    replyWith(RECEIPT);
    const { client, readCounts } = await openViews([
      ...OPEN_VIEWS,
      trashKeys.summary,
      seriesKeys.detail(SERIES_ID),
      notesKeys.bySeries(SERIES_ID),
    ]);
    const { result } = renderHook(() => useDeleteSeries(SERIES_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync());

    expect(readCounts()).toEqual([2, 2, 2, 2, 2, 1, 1]);
    expect(client.getQueryData(seriesKeys.detail(SERIES_ID))).toBeUndefined();
  });
});

async function openViews(keys: readonly QueryKey[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const watched = await Promise.all(keys.map((key) => watchedQuery(client, key)));
  return {
    client,
    readCounts: () => watched.map(({ queryFn }) => queryFn.mock.calls.length),
  };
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
