import { describe, expect, it } from "vitest";

import type { PresenceEvidence } from "@/lib/content-state";

import type { NotesArchiveListSnapshot } from "./notes-archive-list-state";

import { hidesSpoilersByCharacter, notesArchiveContentState } from "./notes-archive-list-state";
import { makeBookNote } from "./notes.fixtures";

type ArchiveInput = {
  base?: PresenceEvidence;
  context?: PresenceEvidence;
  hasFilters?: boolean;
  hasSearch?: boolean;
  hidesSpoilers?: boolean;
  list?: Partial<NotesArchiveListSnapshot>;
};

const EMPTY_PAGES = { pages: [{ items: [] }] };

function archive({
  base = "present",
  context,
  hasFilters = false,
  hasSearch = false,
  hidesSpoilers = false,
  list = {},
}: ArchiveInput = {}) {
  return notesArchiveContentState({
    base,
    context,
    criteria: { hasFilters, hasSearch },
    hidesSpoilersByCharacter: hidesSpoilers,
    list: snapshot(list),
  });
}

function snapshot(overrides: Partial<NotesArchiveListSnapshot> = {}): NotesArchiveListSnapshot {
  return {
    data: { pages: [{ items: [makeBookNote({ id: "note-1" })] }] },
    fetchStatus: "idle",
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    isPlaceholderData: false,
    status: "success",
    ...overrides,
  };
}

describe("notesArchiveContentState", () => {
  it("loads while the first page is on its way", () => {
    const { state } = archive({
      list: { data: undefined, fetchStatus: "fetching", status: "pending" },
    });

    expect(state).toEqual({ kind: "loading" });
  });

  it("fails when the first page never arrives", () => {
    const { content, state } = archive({ list: { data: undefined, status: "error" } });

    expect(state).toEqual({ kind: "error" });
    expect(content.base).toEqual({ kind: "error" });
  });

  it("calls an empty answer without search or filters an empty library even with an unknown base", () => {
    const { state } = archive({ base: "unknown", list: { data: EMPTY_PAGES } });

    expect(state).toEqual({ kind: "empty", reason: "library" });
  });

  it("names the search and the filters together when both leave nothing", () => {
    const { state } = archive({ hasFilters: true, hasSearch: true, list: { data: EMPTY_PAGES } });

    expect(state).toEqual({ kind: "empty", reason: "combined" });
  });

  it("blames the search alone when no filter is applied", () => {
    const { state } = archive({ hasSearch: true, list: { data: EMPTY_PAGES } });

    expect(state).toEqual({ kind: "empty", reason: "search" });
  });

  it("blames the filters alone when no search is applied", () => {
    const { state } = archive({ hasFilters: true, list: { data: EMPTY_PAGES } });

    expect(state).toEqual({ kind: "empty", reason: "filters" });
  });

  it("explains an empty spoiler answer that the character filter hides ahead of the search", () => {
    const { state } = archive({
      hasFilters: true,
      hasSearch: true,
      hidesSpoilers: true,
      list: { data: EMPTY_PAGES },
    });

    expect(state).toEqual({ kind: "empty", reason: "spoilerCharacters" });
  });

  it("calls an archive without any notes an empty library even while a search is applied", () => {
    const { state } = archive({
      base: "absent",
      hasFilters: true,
      hasSearch: true,
      hidesSpoilers: true,
      list: { data: EMPTY_PAGES },
    });

    expect(state).toEqual({ kind: "empty", reason: "library" });
  });

  it("calls a book without notes its empty library even while a search is applied", () => {
    const { content, state } = archive({
      base: "unknown",
      context: "absent",
      hasSearch: true,
      list: { data: EMPTY_PAGES },
    });

    expect(content.base).toEqual({ kind: "empty", reason: "contextual" });
    expect(state).toEqual({ kind: "empty", reason: "library" });
  });

  it("blames the search of a book that has notes", () => {
    const { state } = archive({
      base: "unknown",
      context: "present",
      hasSearch: true,
      list: { data: EMPTY_PAGES },
    });

    expect(state).toEqual({ kind: "empty", reason: "search" });
  });

  it("reads an empty unfiltered answer as a book without notes, whatever its stale count said", () => {
    const { content } = archive({
      base: "unknown",
      context: "present",
      list: { data: EMPTY_PAGES },
    });

    expect(content.base).toEqual({ kind: "empty", reason: "contextual" });
  });

  it("keeps loading instead of showing a stale empty answer from the previous query", () => {
    const { state } = archive({ list: { data: EMPTY_PAGES, isPlaceholderData: true } });

    expect(state).toEqual({ kind: "loading" });
  });

  it("marks the previous notes as refreshing and holds the next page while a new query loads", () => {
    const { content, state } = archive({
      list: { fetchStatus: "fetching", hasNextPage: true, isPlaceholderData: true },
    });

    expect(state).toMatchObject({ isRefreshing: true, kind: "ready", nextPage: "none" });
    expect(content.activity).toMatchObject({ canLoadMore: false, update: "updating-criteria" });
  });

  it("keeps the notes still and current during a background refresh of the same query", () => {
    const { content, state } = archive({ list: { fetchStatus: "fetching", hasNextPage: true } });

    expect(state).toMatchObject({ isRefreshing: false, kind: "ready" });
    expect(content.activity).toMatchObject({ canLoadMore: false, update: "refreshing" });
  });

  it("keeps the loaded notes when the next page fails without calling it a refetch failure", () => {
    const { content, state } = archive({
      list: { hasNextPage: true, isFetchNextPageError: true, status: "error" },
    });

    expect(state).toMatchObject({ kind: "ready", nextPage: "error" });
    expect(content.activity.refetchFailed).toBe(false);
  });

  it("reports the next page loading ahead of an earlier failure", () => {
    const { state } = archive({
      list: {
        fetchStatus: "fetching",
        hasNextPage: true,
        isFetchingNextPage: true,
        isFetchNextPageError: true,
      },
    });

    expect(state).toMatchObject({ kind: "ready", nextPage: "loading" });
  });

  it("offers more only while a next page exists and nothing else is loading", () => {
    expect(archive({ list: { hasNextPage: true } })).toMatchObject({
      content: { activity: { canLoadMore: true } },
      state: { nextPage: "idle" },
    });
    expect(archive()).toMatchObject({
      content: { activity: { canLoadMore: false } },
      state: { nextPage: "none" },
    });
  });

  it("keeps the loaded notes and flags the failed refresh", () => {
    const { content, state } = archive({ list: { status: "error" } });

    expect(state).toMatchObject({ kind: "ready" });
    expect(content.activity.refetchFailed).toBe(true);
  });

  it("keeps a cached empty library and flags the failed refresh", () => {
    const { content, state } = archive({ list: { data: EMPTY_PAGES, status: "error" } });

    expect(state).toEqual({ kind: "empty", reason: "library" });
    expect(content.activity.refetchFailed).toBe(true);
  });
});

describe("hidesSpoilersByCharacter", () => {
  it.each([
    { character: ["character-1"], expected: true, filter: "with_spoiler" },
    { character: [], expected: false, filter: "with_spoiler" },
    { character: undefined, expected: false, filter: "with_spoiler" },
    { character: ["character-1"], expected: false, filter: "all" },
  ] as const)(
    "is $expected for the $filter filter with characters $character",
    ({ character, expected, filter }) => {
      expect(hidesSpoilersByCharacter({ character, filter })).toBe(expected);
    },
  );
});
