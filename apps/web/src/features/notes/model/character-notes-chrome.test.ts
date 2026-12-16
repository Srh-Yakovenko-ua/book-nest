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
    },
    {
      expected: { kind: "headingOnly" },
      isPending: true,
      listState: { kind: "loading" },
      name: "shows only the heading during the first load when no notes are known",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: { kind: "error" },
      name: "keeps the toolbar when the notes fail to load",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: READY,
      name: "shows the toolbar once the notes arrive",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: REFRESHING,
      name: "keeps the toolbar while the notes refresh",
    },
  ])("$name", ({ expected, isPending, listState }) => {
    const chrome = characterNotesChrome({
      hasCriteria: false,
      hasKnownContent: false,
      isPending,
      listState,
    });

    expect(chrome).toEqual(expected);
  });
});

describe("characterNotesChrome when the summary knows the character has notes", () => {
  it.each<ChromeCase>([
    {
      expected: { kind: "tools", toolbar: "skeleton" },
      isPending: true,
      listState: { kind: "loading" },
      name: "holds the toolbar's place during the first load",
    },
    {
      expected: { kind: "headingOnly" },
      isPending: false,
      listState: { kind: "empty", reason: "library" },
      name: "still shows only the heading when the list comes back without notes",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: READY,
      name: "shows the toolbar once the notes arrive",
    },
  ])("$name", ({ expected, isPending, listState }) => {
    const chrome = characterNotesChrome({
      hasCriteria: false,
      hasKnownContent: true,
      isPending,
      listState,
    });

    expect(chrome).toEqual(expected);
  });
});

describe("characterNotesChrome with search or filters", () => {
  it.each<ChromeCase>([
    {
      expected: { kind: "tools", toolbar: "skeleton" },
      isPending: true,
      listState: { kind: "loading" },
      name: "holds the toolbar's place during the first load",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: READY,
      name: "shows the toolbar with the matching notes",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: { kind: "empty", reason: "filters" },
      name: "keeps the toolbar when the filters match nothing",
    },
    {
      expected: { kind: "tools", toolbar: "shown" },
      isPending: false,
      listState: { kind: "empty", reason: "search" },
      name: "keeps the toolbar when the search matches nothing",
    },
  ])("$name", ({ expected, isPending, listState }) => {
    const chrome = characterNotesChrome({
      hasCriteria: true,
      hasKnownContent: false,
      isPending,
      listState,
    });

    expect(chrome).toEqual(expected);
  });
});
