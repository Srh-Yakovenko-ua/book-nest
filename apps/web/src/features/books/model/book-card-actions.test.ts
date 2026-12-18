import { describe, expect, it } from "vitest";

import type { BookActionTarget, SingleTarget } from "./book-card-actions";

import {
  bulkActionOutcome,
  isSelectionTarget,
  targetBookIds,
  toBookActionTarget,
} from "./book-card-actions";

const WITCHER = { id: "book-witcher", title: "Відьмак. Останнє бажання" };
const DUNE = { id: "book-dune", title: "Дюна" };
const SOLARIS = { id: "book-solaris", title: "Соляріс" };

const BULK: BookActionTarget = {
  bookIds: [DUNE.id, SOLARIS.id],
  kind: "bulk",
  origin: "library-selection",
};

function singleFrom(origin: SingleTarget["origin"]): SingleTarget {
  return { bookId: WITCHER.id, kind: "single", origin, title: WITCHER.title };
}

describe("toBookActionTarget", () => {
  it("has no target when nothing is selected", () => {
    expect(toBookActionTarget([])).toBeNull();
  });

  it.each([
    { books: [WITCHER], selection: "one book" },
    { books: [WITCHER, WITCHER, WITCHER], selection: "the same book picked three times" },
  ])("acts on a single book with its title for $selection", ({ books }) => {
    expect(toBookActionTarget(books)).toEqual({
      bookId: WITCHER.id,
      kind: "single",
      origin: { kind: "selection" },
      title: WITCHER.title,
    });
  });

  it("acts on every distinct book once, in selection order, for several books", () => {
    expect(toBookActionTarget([DUNE, WITCHER, DUNE, SOLARIS, WITCHER])).toEqual({
      bookIds: [DUNE.id, WITCHER.id, SOLARIS.id],
      kind: "bulk",
      origin: "library-selection",
    });
  });
});

describe("targetBookIds", () => {
  it("lists the one book of a single target", () => {
    expect(targetBookIds(singleFrom({ kind: "details" }))).toEqual([WITCHER.id]);
  });

  it("lists every book of a bulk target", () => {
    expect(targetBookIds(BULK)).toEqual([DUNE.id, SOLARIS.id]);
  });
});

describe("isSelectionTarget", () => {
  it("treats a bulk target as a selection", () => {
    expect(isSelectionTarget(BULK)).toBe(true);
  });

  it("treats a single book picked through the selection as a selection", () => {
    expect(isSelectionTarget(singleFrom({ kind: "selection" }))).toBe(true);
  });

  it.each<{ origin: SingleTarget["origin"]; place: string }>([
    { origin: { kind: "catalog" }, place: "a catalog card" },
    { origin: { kind: "details" }, place: "the book page" },
    { origin: { kind: "favorite" }, place: "the favorites" },
    { origin: { kind: "home" }, place: "the home page" },
    { origin: { kind: "list", listId: "list-1" }, place: "a custom list" },
    { origin: { kind: "series", seriesId: "series-1" }, place: "a series" },
    { origin: { bookId: WITCHER.id, kind: "queue-item" }, place: "a queue item" },
  ])("does not treat a single book opened from $place as a selection", ({ origin }) => {
    expect(isSelectionTarget(singleFrom(origin))).toBe(false);
  });
});

describe("bulkActionOutcome", () => {
  it.each([
    { affected: 3, expected: "all", requested: 3 },
    { affected: 2, expected: "partial", requested: 3 },
    { affected: 1, expected: "partial", requested: 3 },
    { affected: 0, expected: "none", requested: 3 },
  ] as const)(
    "reports $expected when $affected of $requested books changed",
    ({ affected, expected, requested }) => {
      expect(bulkActionOutcome({ requested, result: { affected } })).toBe(expected);
    },
  );
});
