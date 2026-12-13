import { describe, expect, it } from "vitest";

import type { CharacterNotesChrome } from "./character-notes-chrome";
import type { NotesArchiveListState } from "./notes-archive-list-state";

import { characterNotesChrome } from "./character-notes-chrome";
import { makeBookNote } from "./notes.fixtures";

type ChromeCase = {
  expected: CharacterNotesChrome;
  isPending: boolean;
  listState: NotesArchiveListState;
  name: string;
  totalCount: number;
};

type ReadyState = Extract<NotesArchiveListState, { kind: "ready" }>;

const READY: ReadyState = {
  isRefreshing: false,
  kind: "ready",
  nextPage: "idle",
  notes: [makeBookNote({ id: "note-1" }), makeBookNote({ id: "note-2" })],
};

const REFRESHING: ReadyState = { ...READY, isRefreshing: true };

describe("characterNotesChrome without search or filters", () => {
  it.each<ChromeCase>([
    {
      expected: { kind: "headingOnly" },
      isPending: false,
      listState: { kind: "empty", reason: "library" },
      name: "shows only the heading for a character without notes",
      totalCount: 0,
    },
    {
      expected: { kind: "headingOnly" },
      isPending: true,
      listState: { kind: "loading" },
      name: "shows only the heading during the first load when no notes are known",
      totalCount: 0,
    },
    {
      expected: { count: null, kind: "tools", toolbar: { kind: "hidden" } },
      isPending: false,
      listState: { kind: "error" },
      name: "hides the toolbar when the notes fail to load",
      totalCount: 0,
    },
    {
      expected: {
        count: 37,
        kind: "tools",
        toolbar: { counter: { kind: "none" }, kind: "shown" },
      },
      isPending: false,
      listState: READY,
      name: "counts every note in the heading and none in the toolbar",
      totalCount: 37,
    },
    {
      expected: {
        count: null,
        kind: "tools",
        toolbar: { counter: { kind: "updating" }, kind: "shown" },
      },
      isPending: false,
      listState: REFRESHING,
      name: "withholds the outdated count while the notes refresh",
      totalCount: 37,
    },
  ])("$name", ({ expected, isPending, listState, totalCount }) => {
    const chrome = characterNotesChrome({
      hasCriteria: false,
      hasKnownContent: false,
      isPending,
      listState,
      totalCount,
    });

    expect(chrome).toEqual(expected);
  });
});

describe("characterNotesChrome when the summary knows the character has notes", () => {
  it.each<ChromeCase>([
    {
      expected: { count: null, kind: "tools", toolbar: { kind: "skeleton" } },
      isPending: true,
      listState: { kind: "loading" },
      name: "holds the toolbar's place during the first load",
      totalCount: 0,
    },
    {
      expected: { kind: "headingOnly" },
      isPending: false,
      listState: { kind: "empty", reason: "library" },
      name: "still shows only the heading when the list comes back without notes",
      totalCount: 0,
    },
    {
      expected: {
        count: 37,
        kind: "tools",
        toolbar: { counter: { kind: "none" }, kind: "shown" },
      },
      isPending: false,
      listState: READY,
      name: "still counts every note in the heading once the notes arrive",
      totalCount: 37,
    },
  ])("$name", ({ expected, isPending, listState, totalCount }) => {
    const chrome = characterNotesChrome({
      hasCriteria: false,
      hasKnownContent: true,
      isPending,
      listState,
      totalCount,
    });

    expect(chrome).toEqual(expected);
  });
});

describe("characterNotesChrome with search or filters", () => {
  it.each<ChromeCase>([
    {
      expected: { count: null, kind: "tools", toolbar: { kind: "skeleton" } },
      isPending: true,
      listState: { kind: "loading" },
      name: "holds the toolbar's place during the first load",
      totalCount: 0,
    },
    {
      expected: {
        count: null,
        kind: "tools",
        toolbar: { counter: { kind: "results", shown: 2, total: 37 }, kind: "shown" },
      },
      isPending: false,
      listState: READY,
      name: "counts the shown and the matching notes in the toolbar",
      totalCount: 37,
    },
    {
      expected: {
        count: null,
        kind: "tools",
        toolbar: { counter: { kind: "none" }, kind: "shown" },
      },
      isPending: false,
      listState: { kind: "empty", reason: "filters" },
      name: "keeps the toolbar when the filters match nothing",
      totalCount: 0,
    },
    {
      expected: {
        count: null,
        kind: "tools",
        toolbar: { counter: { kind: "none" }, kind: "shown" },
      },
      isPending: false,
      listState: { kind: "empty", reason: "search" },
      name: "keeps the toolbar when the search matches nothing",
      totalCount: 0,
    },
  ])("$name", ({ expected, isPending, listState, totalCount }) => {
    const chrome = characterNotesChrome({
      hasCriteria: true,
      hasKnownContent: false,
      isPending,
      listState,
      totalCount,
    });

    expect(chrome).toEqual(expected);
  });
});
