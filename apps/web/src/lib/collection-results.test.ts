import { describe, expect, it } from "vitest";

import { collectionResultsStatus } from "./collection-results";

const SETTLED_QUERY = {
  isError: false,
  isFetching: false,
  isFetchingNextPage: false,
  isPending: false,
  isPlaceholderData: false,
};

describe("collectionResultsStatus", () => {
  it.each([
    {
      expected: "loading",
      flags: { isFetching: true, isPending: true },
      state: "the first request is still pending",
    },
    { expected: "error", flags: { isError: true }, state: "the request failed" },
    {
      expected: "updating",
      flags: { isFetching: true, isPlaceholderData: true },
      state: "changed criteria still show the previous results as a placeholder",
    },
    {
      expected: "refreshing",
      flags: { isFetching: true },
      state: "the same criteria fetch again",
    },
    {
      expected: "ready",
      flags: { isFetching: true, isFetchingNextPage: true },
      state: "only the next page is loading",
    },
    { expected: "ready", flags: {}, state: "the query has settled" },
  ])("reports $expected when $state", ({ expected, flags }) => {
    expect(collectionResultsStatus({ ...SETTLED_QUERY, ...flags })).toBe(expected);
  });
});
