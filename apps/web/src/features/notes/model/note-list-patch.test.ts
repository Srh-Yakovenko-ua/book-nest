import type { NoteView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { resolveCachedNote } from "./note-list-patch";
import { makeBookNote } from "./notes.fixtures";

const CACHED = makeBookNote({ chapter: null, isFavorite: true, isPinned: false, isSpoiler: false });

describe("resolveCachedNote", () => {
  it.each<{ change: Partial<NoteView>; name: string; params: Record<string, unknown> }>([
    {
      change: { category: "plot" },
      name: "leaves the selected category",
      params: { category: ["characters"], sort: "newest" },
    },
    {
      change: { text: "Зовсім інше" },
      name: "may stop matching the search",
      params: { search: "перше", sort: "newest" },
    },
    {
      change: { isFavorite: false },
      name: "leaves the favorites",
      params: { filter: "favorite", sort: "newest" },
    },
    {
      change: { chapter: "Розділ 2" },
      name: "gets a chapter in the list of notes without one",
      params: { hasChapter: false, sort: "newest" },
    },
    {
      change: { isPinned: true },
      name: "moves up in a list with the pinned notes first",
      params: { filter: "all", sort: "pinned_first" },
    },
    {
      change: { updatedAt: "2027-01-01T00:00:00.000Z" },
      name: "moves up in a list ordered by the last edit",
      params: { filter: "all", sort: "recently_updated" },
    },
  ])("keeps the cached row when the note $name", ({ change, params }) => {
    const updated = { ...CACHED, ...change };

    expect(resolveCachedNote({ cached: CACHED, params, updated })).toEqual(CACHED);
  });

  it.each<{ change: Partial<NoteView>; name: string; params: unknown }>([
    {
      change: { text: "Оновлено" },
      name: "a category filter and a new text",
      params: { category: ["characters"], sort: "newest" },
    },
    {
      change: { isPinned: true, updatedAt: "2027-01-01T00:00:00.000Z" },
      name: "a search and a new pin",
      params: { search: "перше", sort: "newest" },
    },
    { change: { text: "Оновлено" }, name: "no parameters", params: undefined },
  ])("writes the saved note into a list with $name", ({ change, params }) => {
    const updated = { ...CACHED, ...change };

    expect(resolveCachedNote({ cached: CACHED, params, updated })).toEqual(updated);
  });

  it("keeps the cached row when the note is no longer linked to the character of the list", () => {
    const params = { contextCharacterId: "character-1", sort: "newest" };
    const updated = { ...CACHED, text: "Оновлено" };

    expect(resolveCachedNote({ cached: CACHED, params, updated })).toEqual(CACHED);
  });

  it.each<{ name: string; params: Record<string, unknown> }>([
    { name: "without spoilers", params: { filter: "no_spoiler", sort: "newest" } },
    { name: "of one character", params: { character: ["character-1"], sort: "newest" } },
  ])("closes a note that became a spoiler at once in a list $name", ({ params }) => {
    const updated = { ...CACHED, isSpoiler: true };

    expect(resolveCachedNote({ cached: CACHED, params, updated })).toEqual(updated);
  });
});
