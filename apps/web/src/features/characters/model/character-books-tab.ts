import type { BookCharacterView, Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import { isFieldHidden } from "./character-spoiler";

export const CHARACTER_BOOKS_IMPRESSION_FILTERS = ["all", "with", "without"] as const;

export type CharacterBooksFilters = {
  impressions: CharacterBooksImpressionFilter;
  query: string;
};

export type CharacterBooksImpressionFilter = (typeof CHARACTER_BOOKS_IMPRESSION_FILTERS)[number];

export const CHARACTER_BOOKS_LIST = {
  noFilters: { impressions: "all", query: "" } satisfies CharacterBooksFilters,
  searchFrom: 15,
} as const;

export type CharacterBooksFocus =
  { bookId: string; kind: "row" } | { kind: "detail" } | { kind: "list" };

export type CharacterBooksTabView =
  | { appearance: BookCharacterView; canReturn: boolean; kind: "detail" }
  | { canReturn: boolean; kind: "missing" }
  | { kind: "empty" }
  | { kind: "list" };

export function countCharacterBooksByImpression(
  appearances: readonly BookCharacterView[],
): Record<CharacterBooksImpressionFilter, number> {
  const withImpression = appearances.filter(hasVisibleImpression).length;
  return {
    all: appearances.length,
    with: withImpression,
    without: appearances.length - withImpression,
  };
}

export function filterCharacterBooks({
  appearances,
  filters,
}: {
  appearances: readonly BookCharacterView[];
  filters: CharacterBooksFilters;
}): BookCharacterView[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return appearances.filter(
    (appearance) =>
      matchesImpressionFilter({ appearance, filter: filters.impressions }) &&
      (query.length === 0 || appearance.book.title.toLocaleLowerCase().includes(query)),
  );
}

export function hasCharacterBooksCriteria(filters: CharacterBooksFilters): boolean {
  return (
    filters.query.trim().length > 0 ||
    filters.impressions !== CHARACTER_BOOKS_LIST.noFilters.impressions
  );
}

export function hasVisibleImpression(appearance: BookCharacterView): boolean {
  if (isFieldHidden(appearance.hiddenFields, "personalImpression")) return false;
  return (appearance.personalImpression?.trim() ?? "").length > 0;
}

export function resolveCharacterBooksTabView({
  appearances,
  selectedBookId,
}: {
  appearances: readonly BookCharacterView[];
  selectedBookId: Nullable<string>;
}): CharacterBooksTabView {
  const [onlyAppearance, ...otherAppearances] = appearances;
  if (onlyAppearance === undefined) return { kind: "empty" };

  const hasList = otherAppearances.length > 0;
  if (selectedBookId !== null) {
    const appearance = appearances.find((entry) => entry.bookId === selectedBookId);
    return appearance === undefined
      ? { canReturn: true, kind: "missing" }
      : { appearance, canReturn: hasList, kind: "detail" };
  }
  if (hasList) return { kind: "list" };
  return { appearance: onlyAppearance, canReturn: false, kind: "detail" };
}

export function showsCharacterBooksSearch(appearances: readonly BookCharacterView[]): boolean {
  return appearances.length >= CHARACTER_BOOKS_LIST.searchFrom;
}

function matchesImpressionFilter({
  appearance,
  filter,
}: {
  appearance: BookCharacterView;
  filter: CharacterBooksImpressionFilter;
}): boolean {
  switch (filter) {
    case "all":
      return true;
    case "with":
      return hasVisibleImpression(appearance);
    case "without":
      return !hasVisibleImpression(appearance);
    default:
      return assertNever(filter);
  }
}
