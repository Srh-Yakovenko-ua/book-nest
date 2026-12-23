import type { BookCharacterView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterEditValues } from "./character-edit-form";

import {
  findCharacterConflicts,
  keepMyConflictValues,
  takeSavedConflictValues,
} from "./character-edit-conflict";
import { toCharacterEditValues } from "./character-edit-form";
import { makeBookCharacterView, makeCharacterDetails } from "./characters.fixtures";

const BOOK_ID = "book-1";

const STATUS_GROUP = ["status", "statusCustomText", "statusIsSpoiler"] as const;

function bookConflicts({
  current,
  fresh,
  maskedFields = [],
}: {
  current: Partial<CharacterEditValues["book"]>;
  fresh: Partial<BookCharacterView>;
  maskedFields?: readonly string[];
}) {
  const baseline = valuesOf();
  return findCharacterConflicts({
    baseline,
    current: { ...baseline, book: { ...baseline.book, ...current } },
    fresh: valuesOf(fresh),
    maskedFields,
    scope: "book",
  });
}

function valuesOf(appearance: Partial<BookCharacterView> = {}): CharacterEditValues {
  return toCharacterEditValues({
    bookId: BOOK_ID,
    character: makeCharacterDetails({
      appearances: [
        makeBookCharacterView({
          bookId: BOOK_ID,
          description: "Опис",
          status: "active",
          ...appearance,
        }),
      ],
      name: "Ґеральт",
    }),
    locale: "uk",
  });
}

describe("findCharacterConflicts", () => {
  it("finds nothing when only untouched fields were changed elsewhere", () => {
    expect(
      bookConflicts({ current: { description: "Мій опис" }, fresh: { status: "dead" } }),
    ).toEqual([]);
  });

  it("names the field that both sides changed differently", () => {
    expect(
      bookConflicts({
        current: { description: "Мій опис" },
        fresh: { description: "Чужий опис" },
      }),
    ).toEqual([["description", "descriptionIsSpoiler"]]);
  });

  it("accepts the same change made on both sides", () => {
    expect(
      bookConflicts({
        current: { description: "Спільний опис" },
        fresh: { description: "Спільний опис" },
      }),
    ).toEqual([]);
  });

  it("treats a status and its spoiler flag as one choice", () => {
    expect(
      bookConflicts({ current: { status: "dead" }, fresh: { statusIsSpoiler: true } }),
    ).toEqual([STATUS_GROUP]);
  });

  it("never compares a value hidden from the form", () => {
    expect(
      bookConflicts({
        current: { description: "Мій опис" },
        fresh: { description: "Чужий опис" },
        maskedFields: ["description"],
      }),
    ).toEqual([]);
  });
});

describe("settling a conflict", () => {
  it("takes the whole saved group and leaves the other fields alone", () => {
    const target = valuesOf();
    const fresh = valuesOf({ description: "Чужий опис", status: "dead", statusIsSpoiler: true });

    const settled = takeSavedConflictValues({ fresh, group: STATUS_GROUP, scope: "book", target });

    expect(settled.book).toEqual({ ...target.book, status: "dead", statusIsSpoiler: true });
  });

  it("keeps my value under the spoiler flag set elsewhere", () => {
    const baseline = valuesOf();
    const current = { ...baseline, book: { ...baseline.book, status: "dead" as const } };
    const fresh = valuesOf({ statusIsSpoiler: true });

    const settled = keepMyConflictValues({
      baseline,
      current,
      fresh,
      group: STATUS_GROUP,
      scope: "book",
    });

    expect(settled.book).toMatchObject({ status: "dead", statusIsSpoiler: true });
  });
});
