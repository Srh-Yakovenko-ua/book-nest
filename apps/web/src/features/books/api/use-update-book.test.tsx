import type { UpdateBookInput } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { notesKeys } from "@/features/notes/api/notes-keys";
import { quoteKeys } from "@/features/quotes/api/quote-keys";
import { timelineKeys } from "@/features/timeline/api/timeline-keys";
import { queryClientWrapper, seededClient } from "@/test-query-cache";

import { makeBookView } from "../components/book-details.fixtures";
import { useUpdateBook } from "./use-update-book";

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

async function saveBook(input: UpdateBookInput) {
  const client = seededClient(READER_SOURCE_KEYS);
  const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
    wrapper: queryClientWrapper(client),
  });

  await act(() => result.current.mutateAsync(input));

  return READER_SOURCE_KEYS.map((key) => client.getQueryData(key));
}

describe("useUpdateBook reader sources", () => {
  it.each<[string, UpdateBookInput]>([
    ["the reading status", { readingStatus: "finished" }],
    ["the reading progress", { readingProgress: { currentPage: 120 } }],
  ])("drops the story-context views when %s changes", async (_, input) => {
    expect(await saveBook(input)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it.each<[string, UpdateBookInput]>([
    ["the genres", { genres: ["fantasy"] }],
    ["the tags", { tags: ["favourite"] }],
  ])("keeps the story-context views when only %s change", async (_, input) => {
    expect(await saveBook(input)).toEqual([{}, {}, {}, {}, {}]);
  });
});
