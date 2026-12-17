import { describe, expect, it } from "vitest";

import type { GenresListSnapshot } from "./genres-list-state";

import { genresListState } from "./genres-list-state";
import { makeGenreStats } from "./genres.fixtures";

const FANTASY = makeGenreStats();
const ROMANCE = makeGenreStats({ key: "romance", label: "Романтика" });

const NO_CRITERIA = { filters: false, search: false };

const USED_GENRES = 7;

function resolve(
  list: GenresListSnapshot,
  flags = NO_CRITERIA,
  usedGenresCount: number | undefined = USED_GENRES,
) {
  return genresListState({
    hasActiveFilters: flags.filters,
    hasActiveSearch: flags.search,
    list,
    usedGenresCount,
  });
}

function snapshot(overrides: Partial<GenresListSnapshot> = {}): GenresListSnapshot {
  return {
    data: { pages: [{ items: [FANTASY, ROMANCE] }] },
    fetchStatus: "idle",
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    isPlaceholderData: false,
    status: "success",
    ...overrides,
  };
}

describe("genresListState", () => {
  it("is loading before the first page arrives", () => {
    expect(
      resolve(snapshot({ data: undefined, fetchStatus: "fetching", status: "pending" })).base,
    ).toEqual({ kind: "loading", paused: false, reason: "initial" });
  });

  it("is an error when the first page fails", () => {
    expect(resolve(snapshot({ data: undefined, status: "error" })).base).toEqual({
      kind: "error",
    });
  });

  it("flattens every loaded page in server order and allows the next page", () => {
    const state = resolve(
      snapshot({
        data: { pages: [{ items: [FANTASY] }, { items: [ROMANCE] }] },
        hasNextPage: true,
      }),
    );

    expect(state.genres).toEqual([FANTASY, ROMANCE]);
    expect(state.base).toEqual({ kind: "ready" });
    expect(state.activity).toMatchObject({ canLoadMore: true, pagination: "idle", update: "idle" });
  });

  it("keeps previous cards while new criteria load, without a usable next page", () => {
    const state = resolve(
      snapshot({ fetchStatus: "fetching", hasNextPage: true, isPlaceholderData: true }),
    );

    expect(state.base).toEqual({ kind: "ready" });
    expect(state.activity).toMatchObject({
      canLoadMore: false,
      pagination: "none",
      update: "updating-criteria",
    });
  });

  it("treats empty placeholder data as loading rather than a stale empty state", () => {
    expect(
      resolve(
        snapshot({
          data: { pages: [{ items: [] }] },
          fetchStatus: "fetching",
          isPlaceholderData: true,
        }),
        { filters: true, search: false },
      ).base,
    ).toEqual({ kind: "loading", paused: false, reason: "criteria" });
  });

  it("reports the next page as loading, then as failed, while keeping the cards", () => {
    const loading = resolve(
      snapshot({ fetchStatus: "fetching", hasNextPage: true, isFetchingNextPage: true }),
    );
    const failed = resolve(
      snapshot({ hasNextPage: true, isFetchNextPageError: true, status: "error" }),
    );

    expect(loading.genres).toEqual([FANTASY, ROMANCE]);
    expect(loading.activity).toMatchObject({ canLoadMore: false, pagination: "loading" });
    expect(failed.base).toEqual({ kind: "ready" });
    expect(failed.activity).toMatchObject({ pagination: "error", refetchFailed: false });
  });

  it("shows the end of the list only after more than one page", () => {
    expect(resolve(snapshot()).activity).toMatchObject({ allShown: false, pagination: "none" });
    expect(
      resolve(snapshot({ data: { pages: [{ items: [FANTASY] }, { items: [ROMANCE] }] } })).activity
        .allShown,
    ).toBe(true);
  });

  it("keeps cached cards and flags a failed same-key refetch", () => {
    const state = resolve(snapshot({ status: "error" }));

    expect(state.base).toEqual({ kind: "ready" });
    expect(state.activity.refetchFailed).toBe(true);
  });

  it("keeps a cached empty result and flags a failed same-key refetch", () => {
    const state = resolve(snapshot({ data: { pages: [{ items: [] }] }, status: "error" }), {
      filters: false,
      search: true,
    });

    expect(state.base).toEqual({ kind: "empty", reason: "search" });
    expect(state.activity.refetchFailed).toBe(true);
  });

  describe("empty reason", () => {
    const empty = snapshot({ data: { pages: [{ items: [] }] } });

    it("is the first use when nothing narrows the list, even before the summary", () => {
      expect(resolve(empty).base).toEqual({ kind: "empty", reason: "initial" });
      expect(resolve(empty, NO_CRITERIA, undefined).base).toEqual({
        kind: "empty",
        reason: "initial",
      });
    });

    it("stays the first use with criteria applied when no book carries a genre", () => {
      expect(resolve(empty, { filters: true, search: true }, 0).base).toEqual({
        kind: "empty",
        reason: "initial",
      });
    });

    it.each([
      [{ filters: false, search: true }, "search"],
      [{ filters: true, search: false }, "filters"],
      [{ filters: true, search: true }, "combined"],
    ] as const)("classifies a narrowed zero with %o as %s", (flags, reason) => {
      expect(resolve(empty, flags).base).toEqual({ kind: "empty", reason });
    });
  });
});
