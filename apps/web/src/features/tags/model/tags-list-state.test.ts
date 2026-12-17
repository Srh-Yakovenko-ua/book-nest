import type { TagCatalogListItem } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { TagsCatalogSnapshot, TagsCriteria, TagsGlobalCounts } from "./tags-list-state";

import { tagsListState } from "./tags-list-state";

const SLOW_BURN: TagCatalogListItem = {
  booksCount: 3,
  charactersCount: 1,
  color: "rose",
  description: null,
  id: "tag-slow-burn",
  name: "slow burn",
  type: "trope",
  usageCount: 4,
};

const COZY: TagCatalogListItem = {
  ...SLOW_BURN,
  booksCount: 0,
  charactersCount: 0,
  id: "tag-cozy",
  name: "cozy",
  usageCount: 0,
};

const NO_CRITERIA: TagsCriteria = {
  filter: "all",
  hasAdvancedFilters: false,
  hasSearch: false,
};

const COUNTS: TagsGlobalCounts = { totalTagsCount: 5, unusedCount: 2 };

const EMPTY_PAGE = { pages: [{ items: [], totalCount: 0 }] };

function resolve({
  catalog = snapshot(),
  criteria = NO_CRITERIA,
  globalCounts = COUNTS,
}: {
  catalog?: TagsCatalogSnapshot;
  criteria?: TagsCriteria;
  globalCounts?: null | TagsGlobalCounts;
}) {
  return tagsListState({ catalog, criteria, globalCounts: globalCounts ?? undefined });
}

function snapshot(overrides: Partial<TagsCatalogSnapshot> = {}): TagsCatalogSnapshot {
  return {
    data: { pages: [{ items: [SLOW_BURN, COZY], totalCount: 2 }] },
    fetchStatus: "idle",
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    isPlaceholderData: false,
    status: "success",
    ...overrides,
  };
}

describe("tagsListState", () => {
  it("is loading before the first page arrives", () => {
    const state = resolve({
      catalog: snapshot({ data: undefined, fetchStatus: "fetching", status: "pending" }),
    });

    expect(state.catalog).toEqual({ kind: "loading" });
    expect(state.content.base).toEqual({ kind: "loading", paused: false, reason: "initial" });
  });

  it("is an error when the first page fails", () => {
    expect(resolve({ catalog: snapshot({ data: undefined, status: "error" }) }).catalog).toEqual({
      kind: "error",
    });
  });

  it("accumulates every loaded page in server order and allows the next page", () => {
    const state = resolve({
      catalog: snapshot({
        data: {
          pages: [
            { items: [SLOW_BURN], totalCount: 2 },
            { items: [COZY], totalCount: 2 },
          ],
        },
        hasNextPage: true,
      }),
    });

    expect(state.catalog).toMatchObject({ items: [SLOW_BURN, COZY], kind: "list" });
    expect(state.content.activity).toMatchObject({ canLoadMore: true, pagination: "idle" });
  });

  it("keeps the rows while new criteria load, without a usable load-more", () => {
    const state = resolve({
      catalog: snapshot({ fetchStatus: "fetching", hasNextPage: true, isPlaceholderData: true }),
    });

    expect(state.catalog).toMatchObject({ items: [SLOW_BURN, COZY], kind: "list" });
    expect(state.content.activity).toMatchObject({
      canLoadMore: false,
      pagination: "none",
      update: "updating-criteria",
    });
  });

  it("treats empty placeholder data as loading rather than a stale empty state", () => {
    const state = resolve({
      catalog: snapshot({ data: EMPTY_PAGE, fetchStatus: "fetching", isPlaceholderData: true }),
      criteria: { ...NO_CRITERIA, filter: "unused" },
    });

    expect(state.catalog).toEqual({ kind: "loading" });
  });

  it("keeps loaded rows while the next page loads and after it fails, without a refetch notice", () => {
    const loading = resolve({
      catalog: snapshot({ fetchStatus: "fetching", hasNextPage: true, isFetchingNextPage: true }),
    });
    const failed = resolve({
      catalog: snapshot({ hasNextPage: true, isFetchNextPageError: true, status: "error" }),
    });

    expect(loading.content.activity).toMatchObject({ canLoadMore: false, pagination: "loading" });
    expect(failed.catalog).toMatchObject({ kind: "list" });
    expect(failed.content.activity).toMatchObject({ pagination: "error", refetchFailed: false });
  });

  it("keeps the rows and flags a failed same-key refetch", () => {
    const state = resolve({ catalog: snapshot({ status: "error" }) });

    expect(state.catalog).toMatchObject({ kind: "list" });
    expect(state.content.activity.refetchFailed).toBe(true);
  });

  it("hides load-more on the last page", () => {
    expect(resolve({}).content.activity).toMatchObject({ canLoadMore: false, pagination: "none" });
  });

  describe("empty catalog", () => {
    const empty = snapshot({ data: EMPTY_PAGE });

    it("is first use when nothing narrows the query, even before the summary", () => {
      expect(resolve({ catalog: empty }).catalog).toEqual({ kind: "empty", variant: "first-use" });
      expect(resolve({ catalog: empty, globalCounts: null }).catalog).toEqual({
        kind: "empty",
        variant: "first-use",
      });
    });

    it("is first use when the summary reports no tags at all, whatever the criteria", () => {
      expect(
        resolve({
          catalog: empty,
          criteria: { filter: "unused", hasAdvancedFilters: true, hasSearch: true },
          globalCounts: { totalTagsCount: 0, unusedCount: 0 },
        }).catalog,
      ).toEqual({ kind: "empty", variant: "first-use" });
    });

    it("is the positive all-used state for filter=unused with no q/type/color and no unused tags", () => {
      expect(
        resolve({
          catalog: empty,
          criteria: { ...NO_CRITERIA, filter: "unused" },
          globalCounts: { totalTagsCount: 5, unusedCount: 0 },
        }).catalog,
      ).toEqual({ kind: "empty", variant: "all-used" });
    });

    it.each([
      [{ hasAdvancedFilters: true, hasSearch: false }, "filters"],
      [{ hasAdvancedFilters: false, hasSearch: true }, "combined"],
    ] as const)(
      "is not all-used for filter=unused once %o narrows the query",
      (narrowing, variant) => {
        expect(
          resolve({
            catalog: empty,
            criteria: { filter: "unused", ...narrowing },
            globalCounts: { totalTagsCount: 5, unusedCount: 0 },
          }).catalog,
        ).toEqual({ kind: "empty", variant });
      },
    );

    it("stays a filters empty for filter=unused while the summary is unknown", () => {
      expect(
        resolve({
          catalog: empty,
          criteria: { ...NO_CRITERIA, filter: "unused" },
          globalCounts: null,
        }).catalog,
      ).toEqual({ kind: "empty", variant: "filters" });
    });

    it.each([
      [{ ...NO_CRITERIA, hasSearch: true }, "search"],
      [{ ...NO_CRITERIA, hasAdvancedFilters: true }, "filters"],
      [{ ...NO_CRITERIA, filter: "books" }, "filters"],
      [{ filter: "books", hasAdvancedFilters: true, hasSearch: true }, "combined"],
    ] as const)("classifies %o as %s", (criteria, variant) => {
      expect(resolve({ catalog: empty, criteria }).catalog).toEqual({ kind: "empty", variant });
    });

    it("keeps a cached empty result and flags a failed same-key refetch", () => {
      const state = resolve({
        catalog: snapshot({ data: EMPTY_PAGE, status: "error" }),
        criteria: { ...NO_CRITERIA, hasSearch: true },
      });

      expect(state.catalog).toEqual({ kind: "empty", variant: "search" });
      expect(state.content.activity.refetchFailed).toBe(true);
    });
  });
});
