import type { UpdateBookInput } from "@app/shared";

import { EDIT_BOOK_GUARD_KEYS, resolveEditGuardKeys } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { BookEditValues, EditableBook } from "./book-edit-patch";

import { makeBookDetailsView, makeEditGuard } from "../components/book-details.fixtures";
import { BOOK_EDIT_FIELDS, bookEditBaseline, buildBookEditPatch } from "./book-edit-patch";
import { bookViewToFormState } from "./book-view-to-form";

const LIST_IDS = {
  autumn: "33333333-3333-4333-8333-333333333331",
  winter: "33333333-3333-4333-8333-333333333332",
} as const;

const SERIES_ID = "44444444-4444-4444-8444-444444444444";

function bookOf(overrides: Partial<EditableBook> = {}): EditableBook {
  return makeBookDetailsView({ editGuard: makeEditGuard(), ...overrides });
}

function listOf(id: string) {
  return { description: null, id, name: id };
}

function patchOf({
  book = bookOf(),
  edits,
}: {
  book?: EditableBook;
  edits: Partial<UpdateBookInput>;
}) {
  const { values } = bookViewToFormState(book);
  return buildBookEditPatch({
    baseline: bookEditBaseline(book),
    submitted: { ...values, newSeries: undefined, ...edits },
  });
}

describe("buildBookEditPatch", () => {
  it("sends one changed field with the one token that covers it", () => {
    expect(patchOf({ edits: { title: "Кров ельфів" } })).toEqual({
      kind: "ready",
      request: { expectedEdit: { title: "title-v1" }, title: "Кров ельфів" },
    });
  });

  it("reports no change for the values the edit started from", () => {
    expect(patchOf({ edits: {} })).toEqual({ kind: "unchanged" });
  });

  it("ignores the order of genres, formats, tags and lists", () => {
    const book = bookOf({
      formats: ["paper", "ebook"],
      genres: ["fantasy", "adventure"],
      lists: [listOf(LIST_IDS.autumn), listOf(LIST_IDS.winter)],
    });

    expect(
      patchOf({
        book,
        edits: {
          formats: ["ebook", "paper"],
          genres: ["adventure", "fantasy"],
          listIds: [LIST_IDS.winter, LIST_IDS.autumn],
          tags: ["відьмак", "фентезі"],
        },
      }),
    ).toEqual({ kind: "unchanged" });
  });

  it("treats a reordered author list as a change", () => {
    const first = { id: "11111111-1111-4111-8111-111111111111", name: "Перша" };
    const second = { id: "11111111-1111-4111-8111-111111111112", name: "Друга" };

    expect(
      patchOf({
        book: bookOf({ authors: [first, second] }),
        edits: { authors: [{ id: second.id }, { id: first.id }] },
      }),
    ).toEqual({
      kind: "ready",
      request: {
        authors: [{ id: second.id }, { id: first.id }],
        expectedEdit: { authors: "authors-v1" },
      },
    });
  });

  it("treats an empty string and a missing value as the same empty field", () => {
    expect(patchOf({ book: bookOf({ illustrator: null }), edits: { illustrator: "" } })).toEqual({
      kind: "unchanged",
    });
  });

  it("clears a field with null", () => {
    expect(patchOf({ edits: { translator: null } })).toEqual({
      kind: "ready",
      request: { expectedEdit: { translator: "translator-v1" }, translator: null },
    });
  });

  it("clears the publisher with null", () => {
    expect(
      patchOf({
        book: bookOf({ publisher: { id: SERIES_ID, name: "Vivat" } }),
        edits: { publisherId: undefined },
      }),
    ).toEqual({
      kind: "ready",
      request: { expectedEdit: { publisher: "publisher-v1" }, publisherId: null },
    });
  });

  it("clears a rating with null inside the progress block and keeps the status out", () => {
    expect(
      patchOf({
        edits: { readingProgress: { finishedAt: "2026-02-10", impression: "Чудова збірка" } },
      }),
    ).toEqual({
      kind: "ready",
      request: {
        expectedEdit: { reading: "reading-v1" },
        readingProgress: { finishedAt: "2026-02-10", impression: "Чудова збірка", rating: null },
      },
    });
  });

  it("sends the series and the part number together with the book type", () => {
    expect(
      patchOf({ edits: { bookType: "series_part", partNumber: 2, seriesId: SERIES_ID } }),
    ).toEqual({
      kind: "ready",
      request: {
        bookType: "series_part",
        expectedEdit: { seriesPlacement: "seriesPlacement-v1" },
        partNumber: 2,
        seriesId: SERIES_ID,
      },
    });
  });

  it("sends the active ownership block together with a changed ownership status", () => {
    expect(
      patchOf({
        edits: { ownershipStatus: "want_to_buy", purchaseInfo: { storeName: "Yakaboo" } },
      }),
    ).toEqual({
      kind: "ready",
      request: {
        expectedEdit: { ownership: "ownership-v1" },
        ownershipStatus: "want_to_buy",
        purchaseInfo: { storeName: "Yakaboo" },
      },
    });
  });

  it("does not take a book being read out of the queue when only the title changes", () => {
    const book = bookOf({
      isInReadingQueue: true,
      readingProgress: null,
      readingStatus: "reading",
    });

    expect(patchOf({ book, edits: { addToReadingQueue: false, title: "Кров ельфів" } })).toEqual({
      kind: "ready",
      request: { expectedEdit: { title: "title-v1" }, title: "Кров ельфів" },
    });
  });

  it("removes a queued book from the queue when its status becomes finished", () => {
    const book = bookOf({
      isInReadingQueue: true,
      queuePriority: "normal",
      readingProgress: null,
      readingStatus: "want_to_read",
    });

    expect(
      patchOf({ book, edits: { addToReadingQueue: false, readingStatus: "finished" } }),
    ).toMatchObject({
      request: {
        addToReadingQueue: false,
        expectedEdit: { queue: "queue-v1", reading: "reading-v1" },
        readingStatus: "finished",
      },
    });
  });

  it("refuses to build a request when the changed group has no original token", () => {
    expect(
      patchOf({ book: bookOf({ editGuard: undefined }), edits: { title: "Кров ельфів" } }),
    ).toEqual({ guardKeys: ["title"], kind: "unguarded" });
  });
});

describe("BOOK_EDIT_FIELDS", () => {
  const SAMPLE_VALUE_BY_FIELD = {
    addToReadingQueue: true,
    ageCategory: "18_plus",
    authors: [],
    bookType: "solo",
    coverMediaId: null,
    dedication: null,
    deliveryInfo: {},
    description: null,
    formats: [],
    genres: [],
    illustrator: null,
    isbn: null,
    isFavorite: true,
    language: "ukrainian",
    listIds: [],
    loanInfo: {},
    newLists: [],
    newSeries: { genres: [], name: "Відьмак", status: "unknown" },
    originalTitle: null,
    ownershipStatus: "none",
    pagesCount: null,
    partNumber: 1,
    publicationYear: null,
    publisherId: SERIES_ID,
    publisherName: "Vivat",
    purchaseInfo: {},
    queuePriority: "normal",
    queuePriorityReason: null,
    queuePriorityReasonCustomText: null,
    queuePriorityTargetDate: null,
    readingProgress: {},
    readingStatus: "not_started",
    seriesId: SERIES_ID,
    tags: [],
    title: "Останнє бажання",
    translator: null,
  } as const satisfies Record<keyof BookEditValues, unknown>;

  it.each(EDIT_BOOK_GUARD_KEYS)(
    "groups the %s fields the way the server guards them",
    (guardKey) => {
      const grouped = Object.fromEntries(
        BOOK_EDIT_FIELDS[guardKey].map((field) => [field, SAMPLE_VALUE_BY_FIELD[field]]),
      );

      expect(resolveEditGuardKeys(grouped)).toEqual([guardKey]);
    },
  );

  it("covers every field of the form", () => {
    const covered = Object.values(BOOK_EDIT_FIELDS).flat().sort();

    expect(covered).toEqual(Object.keys(SAMPLE_VALUE_BY_FIELD).sort());
  });
});
