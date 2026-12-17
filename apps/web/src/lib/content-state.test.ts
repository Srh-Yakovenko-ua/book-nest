import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/http-client";

import type { CollectionPresence } from "./collection-presence";
import type {
  ContentActivity,
  ContentBase,
  ContentRequest,
  ContentSnapshot,
  EmptyReason,
  PresenceEvidence,
  ResolvedContentState,
} from "./content-state";

import {
  availabilityOf,
  countEvidence,
  entityAvailabilityOf,
  presenceEvidence,
  resolveContentState,
  resolveEmptyReason,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "./content-state";

type EmptyReasonCase = {
  expected: EmptyReason;
  id: string;
  input: Parameters<typeof resolveEmptyReason>[0];
  note: string;
};

type SnapshotOverrides = Partial<Omit<ContentSnapshot, "request">> & {
  request?: Partial<ContentRequest>;
};

type StateCase = {
  expected: ResolvedContentState;
  id: string;
  note: string;
  snapshot: ContentSnapshot;
};

const CRITERIA = {
  filters: { hasFilters: true, hasSearch: false },
  none: { hasFilters: false, hasSearch: false },
  search: { hasFilters: false, hasSearch: true },
  searchAndFilters: { hasFilters: true, hasSearch: true },
};

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
};

const SETTLED_REQUEST: ContentRequest = {
  enabled: true,
  fetchStatus: "idle",
  isPlaceholderData: false,
  status: "success",
};

function snapshotOf({ request, ...overrides }: SnapshotOverrides = {}): ContentSnapshot {
  return {
    base: "present",
    criteria: CRITERIA.none,
    loadedCount: 3,
    ...overrides,
    request: { ...SETTLED_REQUEST, ...request },
  };
}

function stateOf(base: ContentBase, activity: Partial<ContentActivity> = {}): ResolvedContentState {
  return { activity: { ...IDLE_ACTIVITY, ...activity }, base };
}

describe("resolveEmptyReason", () => {
  it.each<EmptyReasonCase>([
    {
      expected: "initial",
      id: "ER01",
      input: { base: "absent", hasFilters: false, hasSearch: false },
      note: "an empty base without criteria",
    },
    {
      expected: "initial",
      id: "ER01",
      input: { base: "absent", context: "absent", hasFilters: false, hasSearch: false },
      note: "an empty base ahead of an empty context",
    },
    {
      expected: "initial",
      id: "ER02",
      input: { base: "absent", hasFilters: false, hasSearch: true },
      note: "an empty base under a search",
    },
    {
      expected: "initial",
      id: "ER03",
      input: { base: "absent", hasFilters: true, hasSearch: false },
      note: "an empty base under filters",
    },
    {
      expected: "initial",
      id: "ER04",
      input: { base: "absent", hasFilters: true, hasSearch: true },
      note: "an empty base under a search and filters",
    },
    {
      expected: "contextual",
      id: "ER05",
      input: { base: "present", context: "absent", hasFilters: false, hasSearch: false },
      note: "an empty context of a filled base without criteria",
    },
    {
      expected: "contextual",
      id: "ER06",
      input: { base: "present", context: "absent", hasFilters: true, hasSearch: true },
      note: "an empty context of a filled base under a search and filters",
    },
    {
      expected: "search",
      id: "ER07",
      input: { base: "present", context: "present", hasFilters: false, hasSearch: true },
      note: "a filled base and context under a search",
    },
    {
      expected: "filters",
      id: "ER08",
      input: { base: "present", hasFilters: true, hasSearch: false, visibility: "visible" },
      note: "a filled global base under filters",
    },
    {
      expected: "combined",
      id: "ER09",
      input: { base: "present", context: "present", hasFilters: true, hasSearch: true },
      note: "a filled base and context under a search and filters",
    },
    {
      expected: "search",
      id: "ER10",
      input: { base: "unknown", context: "unknown", hasFilters: false, hasSearch: true },
      note: "an unknown base under a search",
    },
    {
      expected: "filters",
      id: "ER11",
      input: { base: "unknown", context: "unknown", hasFilters: true, hasSearch: false },
      note: "an unknown base under filters",
    },
    {
      expected: "combined",
      id: "ER12",
      input: { base: "unknown", context: "unknown", hasFilters: true, hasSearch: true },
      note: "an unknown base under a search and filters",
    },
    {
      expected: "neutral",
      id: "ER13",
      input: { base: "unknown", context: "unknown", hasFilters: false, hasSearch: false },
      note: "an unknown base without criteria",
    },
    {
      expected: "contextual",
      id: "ER14",
      input: { base: "unknown", context: "absent", hasFilters: false, hasSearch: false },
      note: "an empty context of an unknown base",
    },
    {
      expected: "neutral",
      id: "ER15",
      input: { base: "absent", hasFilters: false, hasSearch: false, visibility: "hidden" },
      note: "a hidden collection with an empty base",
    },
    {
      expected: "neutral",
      id: "ER15",
      input: {
        base: "present",
        context: "absent",
        hasFilters: true,
        hasSearch: true,
        visibility: "partially-hidden",
      },
      note: "a partially hidden collection with an empty context and criteria",
    },
    {
      expected: "neutral",
      id: "ER15",
      input: { base: "present", hasFilters: false, hasSearch: true, visibility: "unknown" },
      note: "a collection of unknown visibility under a search",
    },
  ])("$id $note gives $expected", ({ expected, input }) => {
    expect(resolveEmptyReason(input)).toBe(expected);
  });
});

describe("resolveContentState", () => {
  it.each<StateCase>([
    {
      expected: stateOf({ kind: "loading", paused: false, reason: "initial" }),
      id: "SD01",
      note: "the first required request without data shows the initial loading",
      snapshot: snapshotOf({
        base: "unknown",
        loadedCount: undefined,
        request: { fetchStatus: "fetching", status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "loading", paused: true, reason: "initial" }),
      id: "SD19",
      note: "a paused first request reports the paused loading",
      snapshot: snapshotOf({
        base: "unknown",
        loadedCount: undefined,
        request: { fetchStatus: "paused", status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "loading", paused: false, reason: "initial" }),
      id: "SD11",
      note: "a new scope without its own cache loads even though the base is known",
      snapshot: snapshotOf({
        context: "present",
        loadedCount: undefined,
        request: { fetchStatus: "fetching", status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "error" }),
      id: "SD04",
      note: "a failed first request without data shows the error",
      snapshot: snapshotOf({
        base: "unknown",
        loadedCount: undefined,
        request: { status: "error" },
      }),
    },
    {
      expected: stateOf({ kind: "error" }),
      id: "SD12",
      note: "a failed request for a new scope shows the error, not the previous context",
      snapshot: snapshotOf({
        context: "present",
        loadedCount: undefined,
        request: { status: "error" },
      }),
    },
    {
      expected: stateOf({ kind: "error" }),
      id: "SD21",
      note: "a failed request under new criteria shows the error once the old placeholder is gone",
      snapshot: snapshotOf({
        criteria: CRITERIA.search,
        loadedCount: undefined,
        request: { status: "error" },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "SD02",
      note: "current rows show the collection",
      snapshot: snapshotOf(),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "SD02",
      note: "current rows beat a contradictory empty base and context",
      snapshot: snapshotOf({ base: "absent", context: "absent", loadedCount: 2 }),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "SD15",
      note: "current rows show while the independent summary is still unknown",
      snapshot: snapshotOf({ base: "unknown", loadedCount: 4 }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "search" }),
      id: "SD03",
      note: "a current zero under a search over a filled base names the search",
      snapshot: snapshotOf({ criteria: CRITERIA.search, loadedCount: 0 }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "filters" }),
      id: "SD03",
      note: "a current zero under filters over an unknown base names the filters",
      snapshot: snapshotOf({ base: "unknown", criteria: CRITERIA.filters, loadedCount: 0 }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "initial" }),
      id: "SD03",
      note: "a current zero without criteria is itself the authoritative empty base",
      snapshot: snapshotOf({ base: "unknown", loadedCount: 0 }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "contextual" }),
      id: "SD03",
      note: "a current zero without criteria in a scoped collection confirms the empty context",
      snapshot: snapshotOf({ context: "unknown", loadedCount: 0 }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "neutral" }),
      id: "SD22",
      note: "a current zero under a reading scope stays neutral instead of claiming an empty base",
      snapshot: snapshotOf({ base: "unknown", loadedCount: 0, visibility: "partially-hidden" }),
    },
    {
      expected: stateOf({ kind: "ready" }, { update: "updating-criteria" }),
      id: "SD09",
      note: "rows kept from previous criteria update without offering more pages",
      snapshot: snapshotOf({
        criteria: CRITERIA.search,
        loadedCount: 12,
        pageCount: 2,
        request: { fetchStatus: "fetching", hasNextPage: true, isPlaceholderData: true },
      }),
    },
    {
      expected: stateOf({ kind: "loading", paused: false, reason: "criteria" }),
      id: "SD10",
      note: "an empty placeholder from previous criteria loads instead of showing the old empty",
      snapshot: snapshotOf({
        criteria: CRITERIA.filters,
        loadedCount: 0,
        request: { fetchStatus: "fetching", isPlaceholderData: true },
      }),
    },
    {
      expected: stateOf({ kind: "loading", paused: true, reason: "criteria" }),
      id: "SD10",
      note: "an empty placeholder under a paused request reports the paused criteria loading",
      snapshot: snapshotOf({
        criteria: CRITERIA.filters,
        loadedCount: 0,
        request: { fetchStatus: "paused", isPlaceholderData: true },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { paused: true, update: "updating-criteria" }),
      id: "SD19",
      note: "rows from previous criteria under a paused request report the paused update",
      snapshot: snapshotOf({
        criteria: CRITERIA.filters,
        request: { fetchStatus: "paused", isPlaceholderData: true },
      }),
    },
    {
      expected: stateOf({ kind: "unavailable", reason: "not-found" }),
      id: "SD13",
      note: "a confirmed missing entity outranks cached rows",
      snapshot: snapshotOf({
        availability: "not-found",
        loadedCount: 5,
        pageCount: 2,
        request: { fetchStatus: "fetching", hasNextPage: true },
      }),
    },
    {
      expected: stateOf({ kind: "unavailable", reason: "not-found" }),
      id: "SD13",
      note: "a confirmed missing entity outranks a restriction",
      snapshot: snapshotOf({ availability: "not-found", restricted: true }),
    },
    {
      expected: stateOf({ kind: "unavailable", reason: "access" }),
      id: "SD14",
      note: "lost access outranks cached rows and a failed refetch",
      snapshot: snapshotOf({
        availability: "forbidden",
        loadedCount: 5,
        request: { status: "error" },
      }),
    },
    {
      expected: stateOf({ kind: "restricted" }),
      id: "SD22",
      note: "a safely known restriction hides cached rows",
      snapshot: snapshotOf({ loadedCount: 5, request: { hasNextPage: true }, restricted: true }),
    },
    {
      expected: stateOf({ kind: "loading", paused: false, reason: "initial" }),
      id: "SD20",
      note: "a query waiting on a pending prerequisite shows the loading",
      snapshot: snapshotOf({
        loadedCount: undefined,
        prerequisite: "pending",
        request: { enabled: false, status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "error" }),
      id: "SD20",
      note: "a query blocked by a failed prerequisite shows the error",
      snapshot: snapshotOf({
        loadedCount: undefined,
        prerequisite: "error",
        request: { enabled: false, status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "initial" }),
      id: "SD20",
      note: "an absent prerequisite of a global collection confirms the empty base",
      snapshot: snapshotOf({
        base: "unknown",
        criteria: CRITERIA.search,
        loadedCount: undefined,
        prerequisite: "absent",
        request: { enabled: false, status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "contextual" }),
      id: "SD20",
      note: "an absent prerequisite of a scoped collection confirms the empty context",
      snapshot: snapshotOf({
        context: "unknown",
        loadedCount: undefined,
        prerequisite: "absent",
        request: { enabled: false, status: "pending" },
      }),
    },
    {
      expected: stateOf({ kind: "error" }),
      id: "SD20",
      note: "a disabled query without a stated prerequisite shows the error, not a fake zero",
      snapshot: snapshotOf({
        loadedCount: undefined,
        request: { enabled: false, status: "pending" },
      }),
    },
  ])("$id $note", ({ expected, snapshot }) => {
    expect(resolveContentState(snapshot)).toEqual(expected);
  });

  it.each<StateCase>([
    {
      expected: stateOf({ kind: "ready" }, { update: "refreshing" }),
      id: "SD05",
      note: "a same-query fetch over current rows refreshes them",
      snapshot: snapshotOf({ request: { fetchStatus: "fetching" } }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "filters" }, { update: "refreshing" }),
      id: "SD06",
      note: "a same-query fetch over a current zero keeps the empty state refreshing",
      snapshot: snapshotOf({
        criteria: CRITERIA.filters,
        loadedCount: 0,
        request: { fetchStatus: "fetching" },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { refetchFailed: true }),
      id: "SD07",
      note: "a failed refetch keeps the current rows with the refetch error",
      snapshot: snapshotOf({ request: { status: "error" } }),
    },
    {
      expected: stateOf({ kind: "ready" }, { refetchFailed: true, update: "refreshing" }),
      id: "SD07",
      note: "a retry of the failed refetch keeps the refetch error while refreshing",
      snapshot: snapshotOf({ request: { fetchStatus: "fetching", status: "error" } }),
    },
    {
      expected: stateOf({ kind: "empty", reason: "search" }, { refetchFailed: true }),
      id: "SD08",
      note: "a failed refetch over a current zero keeps the last known empty state",
      snapshot: snapshotOf({
        criteria: CRITERIA.search,
        loadedCount: 0,
        request: { status: "error" },
      }),
    },
  ])("$id $note", ({ expected, snapshot }) => {
    expect(resolveContentState(snapshot)).toEqual(expected);
  });

  it.each<StateCase>([
    {
      expected: stateOf({ kind: "ready" }, { pagination: "loading" }),
      id: "SD17",
      note: "loading the next page shows the footer loading, not a refresh",
      snapshot: snapshotOf({
        loadedCount: 20,
        pageCount: 1,
        request: { fetchStatus: "fetching", hasNextPage: true, isFetchingNextPage: true },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { canLoadMore: true, pagination: "error" }),
      id: "SD18",
      note: "a failed next page shows the footer error, not a refetch error",
      snapshot: snapshotOf({
        loadedCount: 20,
        pageCount: 1,
        request: { hasNextPage: true, isFetchNextPageError: true, status: "error" },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { pagination: "loading" }),
      id: "SD18",
      note: "a retried next page shows the footer loading over its stale error",
      snapshot: snapshotOf({
        loadedCount: 20,
        pageCount: 1,
        request: {
          fetchStatus: "fetching",
          hasNextPage: true,
          isFetchingNextPage: true,
          isFetchNextPageError: true,
          status: "error",
        },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { canLoadMore: true, pagination: "idle" }),
      id: "G34",
      note: "a settled query with more pages can load more",
      snapshot: snapshotOf({ loadedCount: 20, pageCount: 1, request: { hasNextPage: true } }),
    },
    {
      expected: stateOf({ kind: "ready" }, { pagination: "idle", update: "refreshing" }),
      id: "G34",
      note: "a same-query refetch holds back loading more",
      snapshot: snapshotOf({
        loadedCount: 20,
        pageCount: 1,
        request: { fetchStatus: "fetching", hasNextPage: true },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { pagination: "idle", paused: true }),
      id: "G34",
      note: "a paused request holds back loading more",
      snapshot: snapshotOf({
        loadedCount: 20,
        pageCount: 1,
        request: { fetchStatus: "paused", hasNextPage: true },
      }),
    },
    {
      expected: stateOf({ kind: "ready" }, { allShown: true }),
      id: "J44",
      note: "an exhausted collection over several pages reports everything shown",
      snapshot: snapshotOf({ loadedCount: 45, pageCount: 3, request: { hasNextPage: false } }),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "J44",
      note: "a single exhausted page never reports everything shown",
      snapshot: snapshotOf({ loadedCount: 7, pageCount: 1, request: { hasNextPage: false } }),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "J44",
      note: "a query without pages never reports everything shown",
      snapshot: snapshotOf({ loadedCount: 7, request: { hasNextPage: false } }),
    },
    {
      expected: stateOf({ kind: "ready" }),
      id: "J44",
      note: "an unknown next page is not treated as exhausted",
      snapshot: snapshotOf({ loadedCount: 45, pageCount: 3 }),
    },
  ])("$id $note", ({ expected, snapshot }) => {
    expect(resolveContentState(snapshot)).toEqual(expected);
  });
});

describe("toContentRequest", () => {
  it("treats a query without an enabled flag as enabled", () => {
    const request = toContentRequest({
      fetchStatus: "idle",
      isPlaceholderData: false,
      status: "success",
    });

    expect(request.enabled).toBe(true);
  });

  it("keeps a disabled query disabled", () => {
    const request = toContentRequest({
      fetchStatus: "idle",
      isEnabled: false,
      isPlaceholderData: false,
      status: "pending",
    });

    expect(request.enabled).toBe(false);
  });

  it("carries the query status over", () => {
    const request = toContentRequest({
      fetchStatus: "paused",
      isEnabled: true,
      isPlaceholderData: true,
      status: "success",
    });

    expect(request).toMatchObject({
      enabled: true,
      fetchStatus: "paused",
      isPlaceholderData: true,
      status: "success",
    });
  });

  it("carries the infinite query pagination flags over", () => {
    const request = toContentRequest({
      fetchStatus: "fetching",
      hasNextPage: true,
      isFetchingNextPage: true,
      isFetchNextPageError: true,
      isPlaceholderData: false,
      status: "error",
    });

    expect(request).toMatchObject({
      hasNextPage: true,
      isFetchingNextPage: true,
      isFetchNextPageError: true,
    });
  });
});

describe("presenceEvidence", () => {
  it.each<{ expected: PresenceEvidence; note: string; presence: CollectionPresence }>([
    { expected: "absent", note: "a ready zero total", presence: { kind: "ready", total: 0 } },
    { expected: "present", note: "a ready nonzero total", presence: { kind: "ready", total: 4 } },
    { expected: "unknown", note: "a pending total", presence: { kind: "pending" } },
    { expected: "unknown", note: "a failed total", presence: { kind: "error", retry: vi.fn() } },
  ])("reads $note as $expected", ({ expected, presence }) => {
    expect(presenceEvidence(presence)).toBe(expected);
  });
});

describe("countEvidence", () => {
  it.each<{ count: number | undefined; expected: PresenceEvidence }>([
    { count: undefined, expected: "unknown" },
    { count: 0, expected: "absent" },
    { count: 9, expected: "present" },
  ])("reads a count of $count as $expected", ({ count, expected }) => {
    expect(countEvidence(count)).toBe(expected);
  });
});

describe("summaryErrorOwner", () => {
  it.each<{
    expected: ReturnType<typeof summaryErrorOwner>;
    listFailed: boolean;
    note: string;
    summaryFailed: boolean;
  }>([
    { expected: "none", listFailed: false, note: "nothing failed", summaryFailed: false },
    { expected: "summary", listFailed: false, note: "the summary failed", summaryFailed: true },
    { expected: "none", listFailed: true, note: "only the list failed", summaryFailed: false },
    { expected: "collection", listFailed: true, note: "both failed", summaryFailed: true },
  ])("$expected owns the summary error when $note", ({ expected, listFailed, summaryFailed }) => {
    expect(summaryErrorOwner({ listFailed, summaryFailed })).toBe(expected);
  });
});

describe("retryFailedQueries", () => {
  it("refetches only the queries that failed", () => {
    const failedLoad = {
      isLoadingError: true,
      isRefetchError: false,
      refetch: vi.fn(() => Promise.resolve()),
    };
    const failedRefetch = {
      isLoadingError: false,
      isRefetchError: true,
      refetch: vi.fn(() => Promise.resolve()),
    };
    const settled = {
      isLoadingError: false,
      isRefetchError: false,
      refetch: vi.fn(() => Promise.resolve()),
    };

    retryFailedQueries([failedLoad, settled, failedRefetch]);

    expect(failedLoad.refetch).toHaveBeenCalledOnce();
    expect(failedRefetch.refetch).toHaveBeenCalledOnce();
    expect(settled.refetch).not.toHaveBeenCalled();
  });

  it("starts every failed refetch without waiting for the previous one", () => {
    const stalled = {
      isLoadingError: true,
      isRefetchError: false,
      refetch: vi.fn(() => new Promise<never>(() => undefined)),
    };
    const next = {
      isLoadingError: false,
      isRefetchError: true,
      refetch: vi.fn(() => Promise.resolve()),
    };

    retryFailedQueries([stalled, next]);

    expect(next.refetch).toHaveBeenCalledOnce();
  });
});

describe("availabilityOf", () => {
  it.each<{ error: unknown; expected: ReturnType<typeof availabilityOf>; note: string }>([
    { error: new ApiError(404, "Not found"), expected: "not-found", note: "a 404 API error" },
    { error: new ApiError(403, "Forbidden"), expected: "forbidden", note: "a 403 API error" },
    { error: new ApiError(500, "Server error"), expected: "available", note: "a 500 API error" },
    { error: new Error("Network down"), expected: "available", note: "a network failure" },
    { error: null, expected: "available", note: "no error" },
  ])("reads $note as $expected", ({ error, expected }) => {
    expect(availabilityOf(error)).toBe(expected);
  });
});

describe("entityAvailabilityOf", () => {
  const VALID_ID = "0b6f1c2e-4d3a-4f5b-9c8d-7e6f5a4b3c2d";
  const MALFORMED_ID = "not-a-uuid";

  it.each<{
    error: unknown;
    expected: ReturnType<typeof entityAvailabilityOf>;
    id: string;
    note: string;
  }>([
    {
      error: new ApiError(404, "Not found"),
      expected: "not-found",
      id: VALID_ID,
      note: "a 404 API error",
    },
    {
      error: new ApiError(404, "Not found"),
      expected: "not-found",
      id: MALFORMED_ID,
      note: "a 404 for a malformed id",
    },
    {
      error: new ApiError(403, "Forbidden"),
      expected: "forbidden",
      id: VALID_ID,
      note: "a 403 API error",
    },
    {
      error: new ApiError(400, "Validation failed (uuid is expected)"),
      expected: "not-found",
      id: MALFORMED_ID,
      note: "a 400 for a malformed id",
    },
    {
      error: new ApiError(400, "Validation failed (uuid is expected)"),
      expected: "not-found",
      id: "0B6F1C2E-4D3A-4F5B-9C8D-7E6F5A4B3C2",
      note: "a 400 for an id one digit short",
    },
    {
      error: new ApiError(400, "contextBookId must be a UUID"),
      expected: "available",
      id: VALID_ID,
      note: "a 400 for a well-formed id",
    },
    {
      error: new ApiError(400, "Bad request"),
      expected: "available",
      id: "0B6F1C2E-4D3A-4F5B-9C8D-7E6F5A4B3C2D",
      note: "a 400 for an upper-case well-formed id",
    },
    {
      error: new ApiError(500, "Server error"),
      expected: "available",
      id: VALID_ID,
      note: "a 500 API error",
    },
    {
      error: new Error("Network down"),
      expected: "available",
      id: MALFORMED_ID,
      note: "a network failure for a malformed id",
    },
    { error: null, expected: "available", id: MALFORMED_ID, note: "no error" },
  ])("reads $note as $expected", ({ error, expected, id }) => {
    expect(entityAvailabilityOf({ error, id })).toBe(expected);
  });

  it("keeps a 400 available for the collection-level availabilityOf", () => {
    expect(availabilityOf(new ApiError(400, "Bad request"))).toBe("available");
  });
});
