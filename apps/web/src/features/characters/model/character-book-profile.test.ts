import type { MediaView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { BookOverrideField } from "./character-book-profile";

import { bookOverrideVisibilityOf } from "./character-book-profile";
import { makeBookCharacterView, makeCharacterDetails, SPECIES_REFS } from "./characters.fixtures";

const MEDIA_IDS = {
  book: "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f",
  general: "9e8d7c6b-5a4f-4e3d-9c2b-1a0f9e8d7c6b",
};

const PORTRAIT_URLS = {
  general: "https://cdn.example.com/geralt.webp",
  resigned: "https://cdn.example.com/geralt-resigned.webp",
};

const FIELDS: readonly BookOverrideField[] = ["displayName", "portrait", "speciesOverride"];

const GERALT = makeCharacterDetails({
  avatar: portraitOf(MEDIA_IDS.general, PORTRAIT_URLS.general),
  name: "Ґеральт",
  species: SPECIES_REFS.witcher,
});

const BOOK = {
  differing: makeBookCharacterView({
    displayName: "Білий Вовк",
    portrait: portraitOf(MEDIA_IDS.book, PORTRAIT_URLS.general),
    speciesOverride: SPECIES_REFS.mutant,
  }),
  matching: makeBookCharacterView({
    displayName: "Ґеральт",
    portrait: portraitOf(MEDIA_IDS.general, PORTRAIT_URLS.resigned),
    speciesOverride: {
      ...SPECIES_REFS.witcher,
      labels: { en: "Witcher of Rivia", uk: "Відьмак із Рівії" },
    },
  }),
  unset: makeBookCharacterView(),
};

function portraitOf(id: string, url: string): MediaView {
  return {
    contentType: "image/webp",
    createdAt: "2026-01-01T00:00:00.000Z",
    height: 800,
    id,
    kind: "avatar",
    name: null,
    sizeBytes: 12_345,
    urls: { card: url, full: url, thumb: url },
    width: 600,
  };
}

describe("bookOverrideVisibilityOf", () => {
  it.each(
    FIELDS.flatMap((field) =>
      (["unset", "matching", "differing"] as const).flatMap((value) =>
        [false, true].map((revealed) => ({ field, revealed, value })),
      ),
    ),
  )(
    "hides the $field of the $value book while it is a spoiler, revealed: $revealed",
    ({ field, revealed, value }) => {
      const appearance = { ...BOOK[value], hiddenFields: [field] };

      expect(bookOverrideVisibilityOf({ appearance, character: GERALT, field, revealed })).toBe(
        "hidden",
      );
    },
  );

  it.each(FIELDS)("shows a differing %s while only another field is a spoiler", (field) => {
    const appearance = { ...BOOK.differing, hiddenFields: ["personalImpression"] };

    expect(
      bookOverrideVisibilityOf({ appearance, character: GERALT, field, revealed: false }),
    ).toBe("shown");
  });

  it.each(FIELDS.flatMap((field) => [false, true].map((revealed) => ({ field, revealed }))))(
    "leaves out the $field the book does not set, revealed: $revealed",
    ({ field, revealed }) => {
      expect(
        bookOverrideVisibilityOf({ appearance: BOOK.unset, character: GERALT, field, revealed }),
      ).toBe("absent");
    },
  );

  it.each(FIELDS)("shows the %s the book sets apart from the character", (field) => {
    expect(
      bookOverrideVisibilityOf({
        appearance: BOOK.differing,
        character: GERALT,
        field,
        revealed: false,
      }),
    ).toBe("shown");
  });

  it.each(["portrait", "speciesOverride"] as const)(
    "shows the %s the book sets for a character that has none",
    (field) => {
      expect(
        bookOverrideVisibilityOf({
          appearance: BOOK.matching,
          character: makeCharacterDetails({ avatar: null, species: null }),
          field,
          revealed: false,
        }),
      ).toBe("shown");
    },
  );

  it.each(FIELDS)("leaves out the %s the book repeats from the character", (field) => {
    expect(
      bookOverrideVisibilityOf({
        appearance: BOOK.matching,
        character: GERALT,
        field,
        revealed: false,
      }),
    ).toBe("absent");
  });

  it.each(FIELDS)("keeps the repeated %s visible after its spoiler was revealed", (field) => {
    expect(
      bookOverrideVisibilityOf({
        appearance: BOOK.matching,
        character: GERALT,
        field,
        revealed: true,
      }),
    ).toBe("shown");
  });
});
