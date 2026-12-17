import { describe, expect, it } from "vitest";

import type { CollectionResultsStatusKind } from "./collection-results";
import type { ContentActivity, ResolvedContentState } from "./content-state";

import { collectionResultsStatus, contentResultsStatus } from "./collection-results";

const SETTLED_QUERY = {
  isError: false,
  isFetching: false,
  isFetchingNextPage: false,
  isPending: false,
  isPlaceholderData: false,
};

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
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

describe("contentResultsStatus", () => {
  it.each<{ expected: CollectionResultsStatusKind; note: string; state: ResolvedContentState }>([
    {
      expected: "loading",
      note: "the first request is loading",
      state: {
        activity: IDLE_ACTIVITY,
        base: { kind: "loading", paused: false, reason: "initial" },
      },
    },
    {
      expected: "updating",
      note: "new criteria load without usable rows to keep",
      state: {
        activity: IDLE_ACTIVITY,
        base: { kind: "loading", paused: false, reason: "criteria" },
      },
    },
    {
      expected: "paused",
      note: "the first request waits for a connection",
      state: {
        activity: IDLE_ACTIVITY,
        base: { kind: "loading", paused: true, reason: "initial" },
      },
    },
    {
      expected: "paused",
      note: "new criteria wait for a connection without usable rows to keep",
      state: {
        activity: IDLE_ACTIVITY,
        base: { kind: "loading", paused: true, reason: "criteria" },
      },
    },
    {
      expected: "error",
      note: "the first request failed",
      state: { activity: IDLE_ACTIVITY, base: { kind: "error" } },
    },
    {
      expected: "error",
      note: "the owning entity is unavailable",
      state: { activity: IDLE_ACTIVITY, base: { kind: "unavailable", reason: "not-found" } },
    },
    {
      expected: "error",
      note: "the collection is restricted",
      state: { activity: IDLE_ACTIVITY, base: { kind: "restricted" } },
    },
    {
      expected: "updating",
      note: "rows from previous criteria stand in for new ones",
      state: {
        activity: { ...IDLE_ACTIVITY, update: "updating-criteria" },
        base: { kind: "ready" },
      },
    },
    {
      expected: "paused",
      note: "rows from previous criteria stand in while the new request waits for the network",
      state: {
        activity: { ...IDLE_ACTIVITY, paused: true, update: "updating-criteria" },
        base: { kind: "ready" },
      },
    },
    {
      expected: "ready",
      note: "a failed refetch is retried and the banner owns the retry indicator",
      state: {
        activity: { ...IDLE_ACTIVITY, refetchFailed: true, update: "refreshing" },
        base: { kind: "ready" },
      },
    },
    {
      expected: "refreshing",
      note: "the same criteria fetch again over current rows",
      state: { activity: { ...IDLE_ACTIVITY, update: "refreshing" }, base: { kind: "ready" } },
    },
    {
      expected: "refreshing",
      note: "the same criteria fetch again over a current zero",
      state: {
        activity: { ...IDLE_ACTIVITY, update: "refreshing" },
        base: { kind: "empty", reason: "search" },
      },
    },
    {
      expected: "ready",
      note: "the next page is loading",
      state: { activity: { ...IDLE_ACTIVITY, pagination: "loading" }, base: { kind: "ready" } },
    },
    {
      expected: "ready",
      note: "an empty result has settled",
      state: { activity: IDLE_ACTIVITY, base: { kind: "empty", reason: "filters" } },
    },
  ])("reports $expected when $note", ({ expected, state }) => {
    expect(contentResultsStatus(state)).toBe(expected);
  });
});
