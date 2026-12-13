import type { BookCharacterView, Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

export type CharacterBookContext =
  | { appearance: BookCharacterView; kind: "book" }
  | { kind: "global" }
  | { kind: "unavailable" }
  | { kind: "unlinked" };

export type CharacterNotesBookContext =
  CharacterBookContext | { appearances: BookCharacterView[]; kind: "subset" };

type BookContextArgs = {
  appearances: readonly BookCharacterView[];
  bookId: Nullable<string>;
  withoutSelection: "global" | "onlyBook";
};

export function contextBookIdOf(context: CharacterNotesBookContext): Nullable<string> {
  return context.kind === "book" ? context.appearance.bookId : null;
}

export function resolveCharacterBookContext({
  appearances,
  bookId,
  withoutSelection,
}: BookContextArgs): CharacterBookContext {
  if (bookId !== null) {
    const appearance = appearances.find((entry) => entry.bookId === bookId);
    return appearance === undefined ? { kind: "unavailable" } : { appearance, kind: "book" };
  }

  switch (withoutSelection) {
    case "global":
      return { kind: "global" };
    case "onlyBook":
      return onlyBookContextOf(appearances);
    default:
      return assertNever(withoutSelection);
  }
}

export function resolveCharacterNotesBookContext({
  appearances,
  bookIds,
}: {
  appearances: readonly BookCharacterView[];
  bookIds: readonly string[];
}): CharacterNotesBookContext {
  const selectedIds = [...new Set(bookIds)];
  const [firstId = null, ...otherIds] = selectedIds;
  if (otherIds.length === 0) {
    return resolveCharacterBookContext({
      appearances,
      bookId: firstId,
      withoutSelection: "onlyBook",
    });
  }

  const selected = selectedIds.flatMap(
    (bookId) => appearances.find((entry) => entry.bookId === bookId) ?? [],
  );
  return selected.length === selectedIds.length
    ? { appearances: selected, kind: "subset" }
    : { kind: "unavailable" };
}

export function resolveCharacterRelationshipBookContext({
  appearances,
  contextBookId,
  filterBookId,
}: {
  appearances: readonly BookCharacterView[];
  contextBookId: Nullable<string>;
  filterBookId: Nullable<string>;
}): CharacterBookContext {
  const filter = resolveCharacterBookContext({
    appearances,
    bookId: filterBookId,
    withoutSelection: "global",
  });
  if (filter.kind === "unavailable") return filter;
  return resolveCharacterBookContext({
    appearances,
    bookId: contextBookId,
    withoutSelection: "global",
  });
}

function onlyBookContextOf(appearances: readonly BookCharacterView[]): CharacterBookContext {
  const [onlyAppearance, ...otherAppearances] = appearances;
  if (onlyAppearance === undefined) return { kind: "unlinked" };
  return otherAppearances.length === 0
    ? { appearance: onlyAppearance, kind: "book" }
    : { kind: "global" };
}
