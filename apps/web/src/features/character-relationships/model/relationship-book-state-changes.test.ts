import { describe, expect, it } from "vitest";

import type { RelationshipBookStateFormInput } from "./relationship-form-schema";

import {
  bookStateChangedFrom,
  bookStateChangedFromDefaults,
} from "./relationship-book-state-changes";
import { relationshipBookStateDefaults } from "./relationship-form-input";
import { makeEditableBookState, RELATIONSHIP_FIXTURE } from "./relationships.fixtures";

type BookStateCase = {
  change: Partial<RelationshipBookStateFormInput>;
  name: string;
};

const STORED_BOOK_STATE = relationshipBookStateDefaults(
  makeEditableBookState({
    endedPage: 300,
    introducedAudioSeconds: 330,
    introducedChapter: "Розділ 3",
    isTypeSpoiler: true,
    status: "ended",
  }),
);

function changedFromDefaults(change: Partial<RelationshipBookStateFormInput>): boolean {
  return bookStateChangedFromDefaults({ ...relationshipBookStateDefaults(null), ...change });
}

function changedFromStored(change: Partial<RelationshipBookStateFormInput>): boolean {
  return bookStateChangedFrom({
    baseline: STORED_BOOK_STATE,
    current: { ...STORED_BOOK_STATE, ...change },
  });
}

describe("bookStateChangedFromDefaults", () => {
  it("R16 R54 reads untouched book details as unchanged", () => {
    expect(bookStateChangedFromDefaults(relationshipBookStateDefaults(null))).toBe(false);
  });

  it.each<BookStateCase>([
    { change: { description: "   " }, name: "a description of spaces" },
    { change: { introducedChapter: " \t " }, name: "a start chapter of whitespace" },
    { change: { endedChapter: "  " }, name: "an end chapter of spaces" },
    { change: { introducedAudio: "   " }, name: "a start audio time of spaces" },
    { change: { endedAudio: " " }, name: "an end audio time of a space" },
  ])("R16 R54 reads $name as unchanged", ({ change }) => {
    expect(changedFromDefaults(change)).toBe(false);
  });

  it("R16 R54 reads a spoiler flag toggled on and back off as unchanged", () => {
    const toggledOn = { ...relationshipBookStateDefaults(null), isTypeSpoiler: true };

    expect(bookStateChangedFromDefaults({ ...toggledOn, isTypeSpoiler: false })).toBe(false);
  });

  it("R16 R54 reads typed and then cleared text as unchanged", () => {
    const typed = { ...relationshipBookStateDefaults(null), description: "Клятва Неочікуваного" };

    expect(bookStateChangedFromDefaults({ ...typed, description: "" })).toBe(false);
  });

  it.each<BookStateCase>([
    { change: { status: "ended" }, name: "an ended status" },
    { change: { description: "  Клятва Неочікуваного " }, name: "a description" },
    { change: { introducedChapter: "Розділ 3" }, name: "a start chapter" },
    { change: { endedChapter: "Епілог" }, name: "an end chapter" },
    { change: { introducedPage: 12 }, name: "a start page" },
    { change: { endedPage: 300 }, name: "an end page" },
    { change: { introducedAudio: "05:30" }, name: "a valid start audio time" },
    { change: { endedAudio: "1:05:30" }, name: "a valid end audio time" },
    { change: { introducedAudio: "пів години" }, name: "an unreadable start audio time" },
    { change: { endedAudio: "12:7" }, name: "an unreadable end audio time" },
    { change: { isTypeSpoiler: true }, name: "the type spoiler flag" },
    { change: { isDescriptionSpoiler: true }, name: "the description spoiler flag" },
    { change: { hideRelationshipAsSpoiler: true }, name: "the hide-as-spoiler flag" },
  ])("R16 R54 reads $name as a change that needs a confirm", ({ change }) => {
    expect(changedFromDefaults(change)).toBe(true);
  });
});

describe("bookStateChangedFrom a stored book state", () => {
  it("R06 reads the stored book details as unchanged", () => {
    expect(changedFromStored({})).toBe(false);
  });

  it.each<BookStateCase>([
    {
      change: { description: `  ${RELATIONSHIP_FIXTURE.description} ` },
      name: "the stored description padded with spaces",
    },
    {
      change: { introducedChapter: "Розділ 3  " },
      name: "the stored start chapter with trailing spaces",
    },
    { change: { introducedAudio: "05:30" }, name: "the stored start audio time without hours" },
    {
      change: { introducedAudio: "5:30" },
      name: "the stored start audio time without a leading zero",
    },
  ])("R06 reads $name as unchanged", ({ change }) => {
    expect(changedFromStored(change)).toBe(false);
  });

  it.each<BookStateCase>([
    { change: { description: "" }, name: "a cleared stored description" },
    { change: { status: "active" }, name: "the status set back to the default" },
    { change: { endedPage: null }, name: "a cleared stored end page" },
    { change: { introducedAudio: "" }, name: "a cleared stored start audio time" },
    { change: { introducedAudio: "05:31" }, name: "a start audio time one second later" },
    { change: { isTypeSpoiler: false }, name: "the stored type spoiler flag turned off" },
  ])("R06 reads $name as a change", ({ change }) => {
    expect(changedFromStored(change)).toBe(true);
  });
});
