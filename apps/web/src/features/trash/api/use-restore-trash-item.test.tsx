import type { Nullable, TrashItemView, TrashSummaryView } from "@app/shared";

import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { makeCharacterDetails } from "@/features/characters/model/characters.fixtures";
import { makeCustomListCard } from "@/features/lists/model/lists.fixtures";
import { makeSeriesDetailsView } from "@/features/series/model/series.fixtures";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { useRestoreTrashItem } from "./use-restore-trash-item";
import { useTrashSummary } from "./use-trash";

const DELETED_AT = "2026-12-01T10:15:00.000Z";

const SUMMARY: TrashSummaryView = {
  countsByType: {
    book: 1,
    book_list: 0,
    character: 0,
    note: 1,
    quote: 0,
    series: 0,
    timeline: 0,
  },
  retentionDays: 30,
  totalCount: 2,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const restoreReply: { current: () => Response } = {
  current: () => new Response(null, { status: 204 }),
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function restoreHook() {
  const queryClient = createTestQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return renderHook(() => ({ restore: useRestoreTrashItem(), summary: useTrashSummary() }), {
    wrapper: Wrapper,
  });
}

function restoreRequests(): { expectedDeletedAt: Nullable<string>; path: string }[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([input]) => {
      const url = new URL(String(input), "http://localhost");
      return { expectedDeletedAt: url.searchParams.get("expectedDeletedAt"), path: url.pathname };
    });
}

function summaryRequestCount(): number {
  return fetchMock.mock.calls.filter(
    ([input]) => new URL(String(input), "http://localhost").pathname === "/api/trash/summary",
  ).length;
}

function trashItem(
  overrides: Partial<TrashItemView> & Pick<TrashItemView, "entityType" | "id">,
): TrashItemView {
  return {
    context: null,
    deletedAt: DELETED_AT,
    parent: null,
    purgeAt: "2026-12-31T10:15:00.000Z",
    title: "Dune",
    ...overrides,
  };
}

beforeEach(() => {
  restoreReply.current = () => new Response(null, { status: 204 });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (init?.method === "POST") return Promise.resolve(restoreReply.current());
    if (url.pathname === "/api/trash/summary") return Promise.resolve(jsonResponse(SUMMARY));
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useRestoreTrashItem", () => {
  it.each([
    ["book", trashItem({ entityType: "book", id: "book-1" }), "/api/books/book-1/restore"],
    [
      "book_list",
      trashItem({ entityType: "book_list", id: "list-1" }),
      "/api/lists/list-1/restore",
    ],
    [
      "character",
      trashItem({ entityType: "character", id: "character-1" }),
      "/api/characters/character-1/restore",
    ],
    ["note", trashItem({ entityType: "note", id: "note-1" }), "/api/notes/note-1/restore"],
    [
      "quote",
      trashItem({ entityType: "quote", id: "quote-1", parent: { id: "book-9", type: "book" } }),
      "/api/books/book-9/quotes/quote-1/restore",
    ],
    ["series", trashItem({ entityType: "series", id: "series-1" }), "/api/series/series-1/restore"],
    [
      "timeline",
      trashItem({ entityType: "timeline", id: "timeline-1" }),
      "/api/timelines/timeline-1/restore",
    ],
  ])("restores a %s through its route", async (_type, item, path) => {
    const { result } = restoreHook();

    act(() => result.current.restore.mutate(item));

    await waitFor(() =>
      expect(restoreRequests()).toEqual([{ expectedDeletedAt: DELETED_AT, path }]),
    );
  });

  it("sends no request for a quote whose book is unknown", async () => {
    const { result } = restoreHook();

    act(() => result.current.restore.mutate(trashItem({ entityType: "quote", id: "quote-1" })));

    await waitFor(() => expect(result.current.restore.isError).toBe(true));
    expect(restoreRequests()).toEqual([]);
  });

  it("refreshes the trash after a restore", async () => {
    const { result } = restoreHook();
    await waitFor(() => expect(result.current.summary.isSuccess).toBe(true));

    act(() => result.current.restore.mutate(trashItem({ entityType: "note", id: "note-1" })));

    await waitFor(() => expect(summaryRequestCount()).toBe(2));
  });

  it.each([
    { body: makeBookView(), entityType: "book" },
    { body: makeCustomListCard(), entityType: "book_list" },
    { body: makeCharacterDetails(), entityType: "character" },
    { body: makeSeriesDetailsView(), entityType: "series" },
  ] as const)(
    "reads the open trash once after a $entityType is restored",
    async ({ body, entityType }) => {
      restoreReply.current = () => jsonResponse(body);
      const { result } = restoreHook();
      await waitFor(() => expect(result.current.summary.isSuccess).toBe(true));

      act(() => result.current.restore.mutate(trashItem({ entityType, id: "entity-1" })));

      await waitFor(() => expect(result.current.restore.isSuccess).toBe(true));
      expect(summaryRequestCount()).toBe(2);
    },
  );

  it("refreshes the trash when the restore finds a newer deletion", async () => {
    restoreReply.current = () =>
      jsonResponse({ code: "trash_restore_stale", message: "stale" }, 409);
    const { result } = restoreHook();
    await waitFor(() => expect(result.current.summary.isSuccess).toBe(true));

    act(() => result.current.restore.mutate(trashItem({ entityType: "note", id: "note-1" })));

    await waitFor(() => expect(summaryRequestCount()).toBe(2));
  });

  it("leaves the trash alone after a name conflict", async () => {
    restoreReply.current = () =>
      jsonResponse({ code: "trash_restore_name_conflict", message: "taken" }, 409);
    const { result } = restoreHook();
    await waitFor(() => expect(result.current.summary.isSuccess).toBe(true));

    act(() => result.current.restore.mutate(trashItem({ entityType: "note", id: "note-1" })));

    await waitFor(() => expect(result.current.restore.isError).toBe(true));
    expect(summaryRequestCount()).toBe(1);
  });
});
