import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { renderHook } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { waitFor } from "@/test-utils";

import type { NotesActiveFilterEntry } from "./notes-archive-query";

import { NOTES_ARCHIVE } from "./notes-archive-query";
import { useBookNotesTabQuery } from "./use-book-notes-tab-query";

const BOOK_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OTHER_BOOK_ID = "bd2b32e2-8212-4c86-803c-fe7e95e017aa";
const AUTHOR_ID = "86cbc75c-043f-406e-8d2e-4ae4b80c6330";

const CHARACTER_IDS = {
  chani: "76fba97e-174b-491c-9974-5a17be1a0ddc",
  jessica: "5d52df32-08c1-4f48-9b4c-befde8e4d194",
  leto: "fe9470b2-f67a-4c37-8356-dd6a4b108182",
  paul: "5074b65f-83e5-4886-89de-cd9d50605d52",
  stilgar: "3a384c35-13e0-4a27-a532-85477e52f31d",
} as const;

const ACTIVE_URL = new URLSearchParams({
  characterSearch: "paul",
  noteCategory: "plot",
  noteCharacter: `${CHARACTER_IDS.paul},${CHARACTER_IDS.jessica}`,
  noteCustomCategory: "Lore",
  noteFilter: "pinned",
  noteQ: "dune",
  noteSort: "oldest",
  tab: "notes",
}).toString();

function activeFilter(
  entries: readonly NotesActiveFilterEntry[],
  matches: (entry: NotesActiveFilterEntry) => boolean,
): NotesActiveFilterEntry {
  const entry = entries.find(matches);
  if (entry === undefined) throw new Error("the filter is not active");
  return entry;
}

function lastUrl(onUrlUpdate: ReturnType<typeof renderTabQuery>["onUrlUpdate"]): URLSearchParams {
  const event = onUrlUpdate.mock.lastCall?.[0];
  if (event === undefined) throw new Error("the URL was never updated");
  return event.searchParams;
}

function renderTabQuery(searchParams: string) {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const view = renderHook(() => useBookNotesTabQuery(BOOK_ID), {
    wrapper: withNuqsTestingAdapter({ hasMemory: true, onUrlUpdate, searchParams }),
  });
  return { onUrlUpdate, ...view };
}

describe("useBookNotesTabQuery", () => {
  it("separates an active search from the other filters", () => {
    const { result } = renderTabQuery("?noteQ=dune");

    expect(result.current.hasActiveSearch).toBe(true);
    expect(result.current.hasActiveFilters).toBe(true);
    expect(result.current.hasFiltersBesidesSearch).toBe(false);
  });

  it.each([
    "?noteFilter=pinned",
    "?noteCustomCategory=Lore",
    `?noteCharacter=${CHARACTER_IDS.paul}`,
  ])("counts %s as a filter besides the search", (searchParams) => {
    const { result } = renderTabQuery(searchParams);

    expect(result.current.hasFiltersBesidesSearch).toBe(true);
  });

  it("counts the category and character groups, not their values", () => {
    const { result } = renderTabQuery(
      new URLSearchParams({
        noteCategory: "plot,question",
        noteCharacter: Object.values(CHARACTER_IDS).join(","),
        noteCustomCategory: "Lore",
      }).toString(),
    );

    expect(result.current.activeDimensionCount).toBe(2);
  });

  it("applies the categories and characters in one URL update without touching the rest", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);

    act(() =>
      result.current.applyAdvanced({
        ...NOTES_ARCHIVE.emptyDimensions,
        category: ["question"],
        character: [CHARACTER_IDS.leto],
        customCategory: ["Theme"],
      }),
    );

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(onUrlUpdate).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteCategory: "question",
      noteCharacter: CHARACTER_IDS.leto,
      noteCustomCategory: "Theme",
      noteFilter: "pinned",
      noteQ: "dune",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("writes none of the archive dimensions the tab does not offer", async () => {
    const { onUrlUpdate, result } = renderTabQuery("?tab=notes&noteQ=dune");

    act(() =>
      result.current.applyAdvanced({
        ...NOTES_ARCHIVE.emptyDimensions,
        author: [AUTHOR_ID],
        book: [OTHER_BOOK_ID],
        category: ["plot"],
        hasChapter: false,
        hasPage: true,
      }),
    );

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      noteCategory: "plot",
      noteQ: "dune",
      tab: "notes",
    });
  });

  it("removes only the chosen character", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);
    const paul = activeFilter(
      result.current.activeFilters,
      (entry) =>
        entry.kind === "value" &&
        entry.dimension === "character" &&
        entry.value === CHARACTER_IDS.paul,
    );

    act(() => result.current.removeFilter(paul));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteCategory: "plot",
      noteCharacter: CHARACTER_IDS.jessica,
      noteCustomCategory: "Lore",
      noteFilter: "pinned",
      noteQ: "dune",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("removes only the search through its active filter", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);
    const search = activeFilter(result.current.activeFilters, (entry) => entry.kind === "search");

    act(() => result.current.removeFilter(search));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteCategory: "plot",
      noteCharacter: `${CHARACTER_IDS.paul},${CHARACTER_IDS.jessica}`,
      noteCustomCategory: "Lore",
      noteFilter: "pinned",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("drops only the quick filter when it goes back to all", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);

    act(() => result.current.setFilter("all"));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteCategory: "plot",
      noteCharacter: `${CHARACTER_IDS.paul},${CHARACTER_IDS.jessica}`,
      noteCustomCategory: "Lore",
      noteQ: "dune",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("drops the sort from the URL when it goes back to page", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);

    act(() => result.current.setSort("page"));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteCategory: "plot",
      noteCharacter: `${CHARACTER_IDS.paul},${CHARACTER_IDS.jessica}`,
      noteCustomCategory: "Lore",
      noteFilter: "pinned",
      noteQ: "dune",
      tab: "notes",
    });
  });

  it("resets the filters but keeps the search", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);

    act(() => result.current.clearFilters());

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteQ: "dune",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("clears the search and every filter but keeps the sort and the tab", async () => {
    const { onUrlUpdate, result } = renderTabQuery(ACTIVE_URL);

    act(() => result.current.clearAll());

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(Object.fromEntries(lastUrl(onUrlUpdate))).toEqual({
      characterSearch: "paul",
      noteSort: "oldest",
      tab: "notes",
    });
  });

  it("keeps the book scope after clearing everything", async () => {
    const { result } = renderTabQuery(ACTIVE_URL);

    act(() => result.current.clearAll());

    await waitFor(() => expect(result.current.state.q).toBe(""));
    expect(result.current.listParams).toEqual({
      book: [BOOK_ID],
      contextBookId: BOOK_ID,
      filter: "all",
      pageSize: 20,
      scope: "books",
      searchIn: "notes",
      sort: "oldest",
    });
    expect(result.current.datasetParams).toEqual({
      book: [BOOK_ID],
      contextBookId: BOOK_ID,
      searchIn: "notes",
    });
  });
});
