import type { BookCharacterView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { characterImpressionPreviewsOf } from "./character-impression-previews";
import { makeBookCharacterView, makeCharacterAppearanceBook } from "./characters.fixtures";

function appearanceWith(
  bookId: string,
  overrides: Partial<BookCharacterView> = {},
): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id: bookId, title: `Книга ${bookId}` }),
    bookId,
    id: `appearance-${bookId}`,
    ...overrides,
  });
}

const OPEN = appearanceWith("book-1", { personalImpression: "  Сильний  " });
const HIDDEN = appearanceWith("book-2", {
  hiddenFields: ["personalImpression"],
  personalImpression: "Прихований",
});
const SPOILER = appearanceWith("book-3", {
  personalImpression: "Зрадник",
  personalImpressionIsSpoiler: true,
});
const BLANK = appearanceWith("book-4", { personalImpression: "   " });
const MISSING = appearanceWith("book-5");
const SECOND = appearanceWith("book-6", { personalImpression: "Втомлений" });
const THIRD = appearanceWith("book-7", { personalImpression: "Чесний" });
const FOURTH = appearanceWith("book-8", { personalImpression: "Мудрий" });

describe("characterImpressionPreviewsOf", () => {
  it.each<{ appearances: BookCharacterView[]; expected: [string, string][]; name: string }>([
    { appearances: [], expected: [], name: "no books" },
    {
      appearances: [HIDDEN, SPOILER, BLANK, MISSING],
      expected: [],
      name: "only hidden, spoiler or empty impressions",
    },
    {
      appearances: [HIDDEN, OPEN, SPOILER, BLANK, MISSING, SECOND],
      expected: [
        ["book-1", "Сильний"],
        ["book-6", "Втомлений"],
      ],
      name: "safe impressions between unsafe ones",
    },
    {
      appearances: [FOURTH, HIDDEN, OPEN, SECOND, THIRD],
      expected: [
        ["book-8", "Мудрий"],
        ["book-1", "Сильний"],
        ["book-6", "Втомлений"],
      ],
      name: "more than three safe impressions",
    },
  ])("previews $name in appearance order", ({ appearances, expected }) => {
    expect(
      characterImpressionPreviewsOf(appearances).map((preview) => [preview.bookId, preview.text]),
    ).toEqual(expected);
  });

  it("carries the book of the appearance", () => {
    expect(characterImpressionPreviewsOf([OPEN])).toEqual([
      { book: OPEN.book, bookId: "book-1", text: "Сильний" },
    ]);
  });
});
