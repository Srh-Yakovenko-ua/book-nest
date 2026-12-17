import { describe, expect, it } from "vitest";

import type { InfiniteScrollState } from "./infinite-scroll-state";

import { infiniteScrollStateOf } from "./infinite-scroll-state";

type PaginationCase = {
  expected: InfiniteScrollState;
  note: string;
  pagination: Parameters<typeof infiniteScrollStateOf>[0];
};

describe("infiniteScrollStateOf", () => {
  it.each<PaginationCase>([
    {
      expected: "none",
      note: "rows from previous criteria stand in as a placeholder with more pages",
      pagination: {
        hasNextPage: true,
        isFetchingNextPage: false,
        isFetchNextPageError: false,
        isPlaceholderData: true,
      },
    },
    {
      expected: "none",
      note: "a placeholder carries next-page loading and error flags",
      pagination: {
        hasNextPage: true,
        isFetchingNextPage: true,
        isFetchNextPageError: true,
        isPlaceholderData: true,
      },
    },
    {
      expected: "loading",
      note: "the next page is loading",
      pagination: { hasNextPage: true, isFetchingNextPage: true, isFetchNextPageError: false },
    },
    {
      expected: "loading",
      note: "a failed next page is retried while its stale error flag remains",
      pagination: { hasNextPage: true, isFetchingNextPage: true, isFetchNextPageError: true },
    },
    {
      expected: "error",
      note: "the next page failed and nothing is fetching",
      pagination: { hasNextPage: true, isFetchingNextPage: false, isFetchNextPageError: true },
    },
    {
      expected: "idle",
      note: "current rows have more pages",
      pagination: {
        hasNextPage: true,
        isFetchingNextPage: false,
        isFetchNextPageError: false,
        isPlaceholderData: false,
      },
    },
    {
      expected: "none",
      note: "the last page has loaded",
      pagination: { hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false },
    },
    {
      expected: "none",
      note: "whether a next page exists is still unknown",
      pagination: {
        hasNextPage: undefined,
        isFetchingNextPage: false,
        isFetchNextPageError: false,
      },
    },
  ])("reports $expected when $note", ({ expected, pagination }) => {
    expect(infiniteScrollStateOf(pagination)).toBe(expected);
  });
});
