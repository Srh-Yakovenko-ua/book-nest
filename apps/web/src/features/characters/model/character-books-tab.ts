import type { BookCharacterView, Nullable } from "@app/shared";

import { isFieldHidden } from "./character-spoiler";

export type CharacterBooksFilters = {
  query: string;
  withImpressions: boolean;
};

export const CHARACTER_BOOKS_LIST = {
  noFilters: { query: "", withImpressions: false } satisfies CharacterBooksFilters,
  searchFrom: 6,
} as const;

export type CharacterBooksTabView =
  | { appearance: BookCharacterView; canReturn: boolean; kind: "detail" }
  | { canReturn: boolean; kind: "missing" }
  | { kind: "empty" }
  | { kind: "list" };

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
      (!filters.withImpressions || hasVisibleImpression(appearance)) &&
      (query.length === 0 || appearance.book.title.toLocaleLowerCase().includes(query)),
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
