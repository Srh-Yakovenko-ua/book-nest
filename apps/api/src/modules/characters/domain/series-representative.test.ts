import type { CharacterSummaryView, Nullable, ReadingStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { ReaderSourceBook } from "./default-reader-window.js";
import type { SeriesAppearanceLike } from "./series-representative.js";

import { resolveAsOfSourceBookIds, resolveSeriesSourceAnchor } from "./default-reader-window.js";
import { pickSeriesRepresentatives, sortSeriesSummaries } from "./series-representative.js";

const BOOK_ONE = "11111111-1111-4111-8111-111111111111";
const BOOK_TWO = "22222222-2222-4222-8222-222222222222";
const BOOK_THREE = "33333333-3333-4333-8333-333333333333";
const BOOK_TWO_ALT = "44444444-4444-4444-8444-444444444444";
const BOOK_UNNUMBERED = "55555555-5555-4555-8555-555555555555";

const finishedSeriesBooks = [
  sourceBook({ id: BOOK_ONE, partNumber: 1, readingStatus: "finished" }),
  sourceBook({ id: BOOK_TWO, partNumber: 2, readingStatus: "finished" }),
  sourceBook({ id: BOOK_THREE, partNumber: 3, readingStatus: "finished" }),
];

function appearance(
  overrides: Partial<SeriesAppearanceLike> & { bookId: string },
): SeriesAppearanceLike {
  return {
    characterId: "character",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function sourceBook({
  id,
  partNumber,
  readingStatus,
}: {
  id: string;
  partNumber: Nullable<number>;
  readingStatus: ReadingStatus;
}): ReaderSourceBook {
  return { id, partNumber, readingProgress: null, readingStatus };
}

function summary(overrides: Partial<CharacterSummaryView>): CharacterSummaryView {
  return {
    avatar: null,
    characterId: "character",
    displayName: null,
    entityKind: "individual",
    hiddenFields: [],
    id: "appearance",
    importance: "supporting",
    isFavorite: false,
    isPovCharacter: false,
    name: "Nameless",
    portrait: null,
    status: "active",
    ...overrides,
  };
}

describe("resolveAsOfSourceBookIds", () => {
  const tiedSibling = sourceBook({ id: BOOK_TWO_ALT, partNumber: 2, readingStatus: "finished" });
  const unnumberedBook = sourceBook({
    id: BOOK_UNNUMBERED,
    partNumber: null,
    readingStatus: "finished",
  });

  it("masks a finished book past the context part number", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_TWO, partNumber: 2 },
      seriesBooks: finishedSeriesBooks,
    });

    expect(ids.sort()).toEqual([BOOK_ONE, BOOK_TWO]);
  });

  it("narrows the window to the context book when a sibling shares its part number", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_TWO, partNumber: 2 },
      seriesBooks: [...finishedSeriesBooks, tiedSibling],
    });

    expect(ids).toEqual([BOOK_TWO]);
  });

  it("keeps the context book itself when it is the tied sibling", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_TWO_ALT, partNumber: 2 },
      seriesBooks: [...finishedSeriesBooks, tiedSibling],
    });

    expect(ids).toEqual([BOOK_TWO_ALT]);
  });

  it("keeps a finished sequential series unchanged up to the context part", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_THREE, partNumber: 3 },
      seriesBooks: finishedSeriesBooks,
    });

    expect(ids.sort()).toEqual([BOOK_ONE, BOOK_TWO, BOOK_THREE]);
  });

  it("narrows the window to the context book when a series book has no part number", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_TWO, partNumber: 2 },
      seriesBooks: [...finishedSeriesBooks, unnumberedBook],
    });

    expect(ids).toEqual([BOOK_TWO]);
  });

  it("falls back to only the context book when its part number is unknown", () => {
    const ids = resolveAsOfSourceBookIds({
      anchor: { id: BOOK_UNNUMBERED, partNumber: null },
      seriesBooks: [...finishedSeriesBooks, unnumberedBook],
    });

    expect(ids).toEqual([BOOK_UNNUMBERED]);
  });
});

describe("pickSeriesRepresentatives", () => {
  const partNumberByBookId = new Map<string, null | number>([
    [BOOK_ONE, 1],
    [BOOK_THREE, 3],
    [BOOK_TWO, 2],
    [BOOK_UNNUMBERED, null],
  ]);

  it("keeps a single appearance per character", () => {
    const result = pickSeriesRepresentatives({
      appearances: [appearance({ bookId: BOOK_ONE, characterId: "paul" })],
      contextBookId: undefined,
      partNumberByBookId,
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.bookId).toBe(BOOK_ONE);
  });

  it("prefers the context book appearance", () => {
    const result = pickSeriesRepresentatives({
      appearances: [
        appearance({ bookId: BOOK_ONE, characterId: "paul" }),
        appearance({ bookId: BOOK_TWO, characterId: "paul" }),
      ],
      contextBookId: BOOK_ONE,
      partNumberByBookId,
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.bookId).toBe(BOOK_ONE);
  });

  it("uses the latest allowed appearance by part number without a context", () => {
    const result = pickSeriesRepresentatives({
      appearances: [
        appearance({ bookId: BOOK_ONE, characterId: "paul" }),
        appearance({ bookId: BOOK_THREE, characterId: "paul" }),
        appearance({ bookId: BOOK_TWO, characterId: "paul" }),
      ],
      contextBookId: undefined,
      partNumberByBookId,
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.bookId).toBe(BOOK_THREE);
  });

  it("prefers a numbered appearance over an unnumbered one", () => {
    const result = pickSeriesRepresentatives({
      appearances: [
        appearance({ bookId: BOOK_UNNUMBERED, characterId: "paul" }),
        appearance({ bookId: BOOK_ONE, characterId: "paul" }),
      ],
      contextBookId: undefined,
      partNumberByBookId,
    });
    expect(result[0]?.bookId).toBe(BOOK_ONE);
  });

  it("breaks equal part numbers by the newer appearance", () => {
    const partNumbers = new Map<string, null | number>([
      [BOOK_TWO, 2],
      [BOOK_TWO_ALT, 2],
    ]);
    const result = pickSeriesRepresentatives({
      appearances: [
        appearance({
          bookId: BOOK_TWO,
          characterId: "paul",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        }),
        appearance({
          bookId: BOOK_TWO_ALT,
          characterId: "paul",
          createdAt: new Date("2026-02-01T00:00:00.000Z"),
        }),
      ],
      contextBookId: undefined,
      partNumberByBookId: partNumbers,
    });
    expect(result[0]?.bookId).toBe(BOOK_TWO_ALT);
  });

  it("returns one representative per distinct character", () => {
    const result = pickSeriesRepresentatives({
      appearances: [
        appearance({ bookId: BOOK_ONE, characterId: "paul" }),
        appearance({ bookId: BOOK_TWO, characterId: "paul" }),
        appearance({ bookId: BOOK_ONE, characterId: "chani" }),
      ],
      contextBookId: undefined,
      partNumberByBookId,
    });
    expect(result.map((row) => row.characterId).sort()).toEqual(["chani", "paul"]);
  });
});

describe("resolveSeriesSourceAnchor", () => {
  it("returns no anchor for a series with no books", () => {
    expect(resolveSeriesSourceAnchor([])).toEqual({ anchor: null, source: "none" });
  });

  it("picks the finished book with the greatest part number", () => {
    const result = resolveSeriesSourceAnchor([
      sourceBook({ id: BOOK_ONE, partNumber: 1, readingStatus: "finished" }),
      sourceBook({ id: BOOK_THREE, partNumber: 3, readingStatus: "finished" }),
      sourceBook({ id: BOOK_TWO, partNumber: 2, readingStatus: "finished" }),
    ]);

    expect(result).toMatchObject({ anchor: { id: BOOK_THREE }, source: "last_finished_book" });
  });

  it("ignores unread later books when choosing the last finished", () => {
    const result = resolveSeriesSourceAnchor([
      sourceBook({ id: BOOK_ONE, partNumber: 1, readingStatus: "finished" }),
      sourceBook({ id: BOOK_TWO, partNumber: 2, readingStatus: "not_started" }),
      sourceBook({ id: BOOK_THREE, partNumber: 3, readingStatus: "want_to_read" }),
    ]);

    expect(result).toMatchObject({ anchor: { id: BOOK_ONE }, source: "last_finished_book" });
  });

  it("reports an ambiguous anchor instead of preferring a numbered finished book over an unnumbered one", () => {
    const result = resolveSeriesSourceAnchor([
      sourceBook({ id: BOOK_UNNUMBERED, partNumber: null, readingStatus: "finished" }),
      sourceBook({ id: BOOK_TWO, partNumber: 2, readingStatus: "finished" }),
    ]);

    expect(result).toEqual({ anchor: null, source: "ambiguous" });
  });

  it("returns no anchor instead of falling back to the first book when nothing is started", () => {
    const result = resolveSeriesSourceAnchor([
      sourceBook({ id: BOOK_TWO, partNumber: 2, readingStatus: "not_started" }),
      sourceBook({ id: BOOK_ONE, partNumber: 1, readingStatus: "not_started" }),
    ]);

    expect(result).toEqual({ anchor: null, source: "none" });
  });
});

describe("sortSeriesSummaries", () => {
  it("sorts by name", () => {
    const result = sortSeriesSummaries({
      sort: "name",
      summaries: [summary({ name: "Chani" }), summary({ name: "Alia" })],
    });
    expect(result.map((row) => row.name)).toEqual(["Alia", "Chani"]);
  });

  it("sorts by importance rank then name", () => {
    const result = sortSeriesSummaries({
      sort: "importance",
      summaries: [
        summary({ importance: "supporting", name: "Chani" }),
        summary({ importance: "central", name: "Zed" }),
        summary({ importance: "central", name: "Alia" }),
      ],
    });
    expect(result.map((row) => `${row.importance}:${row.name}`)).toEqual([
      "central:Alia",
      "central:Zed",
      "supporting:Chani",
    ]);
  });

  it("places unspecified importance after every explicit importance", () => {
    const result = sortSeriesSummaries({
      sort: "importance",
      summaries: [
        summary({ importance: "not_specified", name: "Alia" }),
        summary({ importance: "mentioned", name: "Zed" }),
        summary({ importance: "central", name: "Chani" }),
      ],
    });
    expect(result.map((row) => row.importance)).toEqual(["central", "mentioned", "not_specified"]);
  });
});
