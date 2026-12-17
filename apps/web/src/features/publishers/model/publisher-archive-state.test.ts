import { describe, expect, it } from "vitest";

import {
  resolvePublishersArchiveState,
  resolvePublishersEmptyEntry,
} from "./publisher-archive-state";
import { makePublisherListItem } from "./publisher.fixtures";

type ArchiveInput = Parameters<typeof resolvePublishersArchiveState>[0];

const SETTLED_LIST = {
  data: { items: [] },
  fetchStatus: "idle",
  isPlaceholderData: false,
  status: "success",
} as const satisfies ArchiveInput["list"];

const BASE = {
  hasActiveFilters: false,
  hasActiveSearch: false,
  list: SETTLED_LIST,
  publishersCount: 4,
} as const satisfies ArchiveInput;

function withList(list: Partial<ArchiveInput["list"]>, input: Partial<ArchiveInput> = {}) {
  return resolvePublishersArchiveState({ ...BASE, ...input, list: { ...SETTLED_LIST, ...list } });
}

describe("resolvePublishersArchiveState", () => {
  it("reports an initial error when the first page failed without data", () => {
    expect(withList({ data: undefined, status: "error" }).base).toEqual({ kind: "error" });
  });

  it("reports an initial load while the first page is pending", () => {
    expect(withList({ data: undefined, fetchStatus: "fetching", status: "pending" }).base).toEqual({
      kind: "loading",
      paused: false,
      reason: "initial",
    });
  });

  it("passes a paused first load through", () => {
    expect(withList({ data: undefined, fetchStatus: "paused", status: "pending" }).base).toEqual({
      kind: "loading",
      paused: true,
      reason: "initial",
    });
  });

  it("reports the first-use empty when the summary confirms zero publishers, criteria included", () => {
    expect(
      withList({}, { hasActiveFilters: true, hasActiveSearch: true, publishersCount: 0 }).base,
    ).toEqual({ kind: "empty", reason: "initial" });
  });

  it("treats a current zero without criteria as the first-use empty while the summary is unknown", () => {
    expect(withList({}, { publishersCount: undefined }).base).toEqual({
      kind: "empty",
      reason: "initial",
    });
  });

  it.each([
    [{ hasActiveSearch: true }, "search"],
    [{ hasActiveFilters: true }, "filters"],
    [{ hasActiveFilters: true, hasActiveSearch: true }, "combined"],
  ] as const)("classifies a narrowed zero with %o as %s", (criteria, reason) => {
    expect(withList({}, criteria).base).toEqual({ kind: "empty", reason });
  });

  it("classifies a narrowed zero right away while the summary is still unknown", () => {
    expect(withList({}, { hasActiveSearch: true, publishersCount: undefined }).base).toEqual({
      kind: "empty",
      reason: "search",
    });
  });

  it("keeps loaded results and flags a failed same-key refetch", () => {
    const state = withList({ data: { items: [makePublisherListItem()] }, status: "error" });

    expect(state.base).toEqual({ kind: "ready" });
    expect(state.activity.refetchFailed).toBe(true);
  });

  it("does not treat a failed next page as a refetch failure", () => {
    const state = withList({
      data: { items: [makePublisherListItem()] },
      hasNextPage: true,
      isFetchNextPageError: true,
      status: "error",
    });

    expect(state.activity).toMatchObject({ pagination: "error", refetchFailed: false });
  });

  it("keeps previous results marked as updating while new criteria load", () => {
    const state = withList(
      {
        data: { items: [makePublisherListItem()] },
        fetchStatus: "fetching",
        isPlaceholderData: true,
      },
      { hasActiveSearch: true },
    );

    expect(state.base).toEqual({ kind: "ready" });
    expect(state.activity).toMatchObject({ canLoadMore: false, update: "updating-criteria" });
  });

  it("never shows a previous zero while new criteria load, even over a confirmed empty base", () => {
    const placeholderZero = { fetchStatus: "fetching", isPlaceholderData: true } as const;

    expect(withList(placeholderZero, { hasActiveSearch: true }).base).toEqual({
      kind: "loading",
      paused: false,
      reason: "criteria",
    });
    expect(withList(placeholderZero, { hasActiveSearch: true, publishersCount: 0 }).base).toEqual({
      kind: "loading",
      paused: false,
      reason: "criteria",
    });
  });

  it("allows loading more only while nothing is fetching", () => {
    const items = [makePublisherListItem()];

    expect(withList({ data: { items }, hasNextPage: true }).activity.canLoadMore).toBe(true);
    expect(
      withList({ data: { items }, fetchStatus: "fetching", hasNextPage: true }).activity
        .canLoadMore,
    ).toBe(false);
  });
});

describe("resolvePublishersEmptyEntry", () => {
  it.each([
    [false, "pending"],
    [true, "error"],
  ] as const)("without a summary, failed %s, resolves to %s", (summaryFailed, entry) => {
    expect(resolvePublishersEmptyEntry({ summary: null, summaryFailed })).toBe(entry);
  });

  it("asks for the first book when the library has none", () => {
    expect(
      resolvePublishersEmptyEntry({
        summary: { booksWithoutPublisherCount: 0, booksWithPublisherCount: 0 },
        summaryFailed: false,
      }),
    ).toBe("addFirstBook");
  });

  it.each([
    [3, 0],
    [2, 5],
  ])(
    "leads to the missing publishers with %i books without one and %i with one",
    (booksWithoutPublisherCount, booksWithPublisherCount) => {
      expect(
        resolvePublishersEmptyEntry({
          summary: { booksWithoutPublisherCount, booksWithPublisherCount },
          summaryFailed: false,
        }),
      ).toBe("fillMissingPublishers");
    },
  );

  it("falls back to adding a book when every book already has a publisher", () => {
    expect(
      resolvePublishersEmptyEntry({
        summary: { booksWithoutPublisherCount: 0, booksWithPublisherCount: 5 },
        summaryFailed: false,
      }),
    ).toBe("addBook");
  });
});
