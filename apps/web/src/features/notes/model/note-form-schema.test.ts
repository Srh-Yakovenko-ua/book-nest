import { describe, expect, it } from "vitest";

import type { NoteCharacterOption } from "./note-characters";
import type { NoteFormValues } from "./note-form-schema";

import { noteCreateRequest, noteFormDefaults, noteUpdateInput } from "./note-form-schema";
import { makeBookNote, makeSeriesNote } from "./notes.fixtures";

const PAUL: NoteCharacterOption = { avatarUrl: null, id: "character-paul", name: "Пол" };
const CHANI: NoteCharacterOption = { avatarUrl: null, id: "character-chani", name: "Чані" };
const BOOK = { author: "Френк Герберт", cover: null, id: "book-1", title: "Дюна" };

function bookValues(overrides: Partial<NoteFormValues> = {}): NoteFormValues {
  const defaults = noteFormDefaults({ entity: { book: BOOK, type: "book" } });
  return {
    ...defaults,
    category: null,
    entity: { book: BOOK, type: "book" },
    text: "Думка",
    ...overrides,
  };
}

describe("noteFormDefaults character context", () => {
  it("starts a character note with the character fixed and the characters category", () => {
    const defaults = noteFormDefaults({ character: PAUL, entity: null });

    expect(defaults.characters).toEqual([PAUL]);
    expect(defaults.category).toBe("characters");
  });

  it("starts a plain note without characters or category", () => {
    const defaults = noteFormDefaults({ entity: null });

    expect(defaults.characters).toEqual([]);
    expect(defaults.category).toBeNull();
  });

  it("edits the accessible characters of the stored note", () => {
    const note = makeBookNote({
      characters: [
        { avatar: null, characterId: PAUL.id, displayName: null, name: "Пол", portrait: null },
      ],
    });

    expect(noteFormDefaults({ entity: null, note }).characters).toEqual([PAUL]);
  });
});

describe("noteCreateRequest characters", () => {
  it("omits characterIds for a note without characters", () => {
    const request = noteCreateRequest(bookValues());

    expect(request.type === "book" ? request.input : null).not.toHaveProperty("characterIds");
  });

  it("sends every selected character id", () => {
    const request = noteCreateRequest(bookValues({ characters: [PAUL, CHANI] }));

    expect(request.type === "book" ? request.input.characterIds : null).toEqual([
      PAUL.id,
      CHANI.id,
    ]);
  });
});

describe("noteUpdateInput characters", () => {
  const linkedNote = makeBookNote({
    characters: [
      { avatar: null, characterId: PAUL.id, displayName: null, name: "Пол", portrait: null },
    ],
  });

  it("leaves characterIds out when the set did not change", () => {
    expect(noteUpdateInput(linkedNote, bookValues({ characters: [PAUL] }))).not.toHaveProperty(
      "characterIds",
    );
  });

  it.each([
    { characters: [], expected: [], label: "an emptied set" },
    { characters: [CHANI], expected: [CHANI.id], label: "a replaced set" },
    { characters: [PAUL, CHANI], expected: [PAUL.id, CHANI.id], label: "an extended set" },
  ])("sends $label", ({ characters, expected }) => {
    expect(noteUpdateInput(linkedNote, bookValues({ characters })).characterIds).toEqual(expected);
  });

  it("never sends characters for a series note", () => {
    expect(
      noteUpdateInput(makeSeriesNote(), bookValues({ characters: [PAUL] })),
    ).not.toHaveProperty("characterIds");
  });
});
