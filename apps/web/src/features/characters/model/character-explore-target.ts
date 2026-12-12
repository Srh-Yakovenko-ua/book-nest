import type { BookCharacterView, Nullable } from "@app/shared";

export type CharacterExploreTarget =
  | { appearances: readonly BookCharacterView[]; kind: "choose" }
  | { bookId: string; kind: "direct" }
  | { kind: "unlinked" };

export function resolveCharacterExploreTarget({
  appearances,
  selectedBookId,
}: {
  appearances: readonly BookCharacterView[];
  selectedBookId: Nullable<string>;
}): CharacterExploreTarget {
  const selected = appearances.find((entry) => entry.bookId === selectedBookId);
  if (selected !== undefined) return { bookId: selected.bookId, kind: "direct" };
  const [onlyAppearance, ...otherAppearances] = appearances;
  if (onlyAppearance === undefined) return { kind: "unlinked" };
  if (otherAppearances.length === 0) return { bookId: onlyAppearance.bookId, kind: "direct" };
  return { appearances, kind: "choose" };
}
