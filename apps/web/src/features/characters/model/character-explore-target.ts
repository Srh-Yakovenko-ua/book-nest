import type { BookCharacterView, CharacterBookExploreSummaryView } from "@app/shared";

import type { CharacterRailScope } from "./character-rail-scope";

export const CHARACTER_EXPLORE_ACTIONS = ["person", "tree"] as const;

const EXPLORE_FLAGS = {
  person: "canExplorePerson",
  tree: "canExploreFamilyTree",
} as const satisfies Record<CharacterExploreAction, keyof CharacterBookExploreSummaryView["graph"]>;

export type CharacterExploreAction = (typeof CHARACTER_EXPLORE_ACTIONS)[number];

export type CharacterExploreTarget =
  | { appearances: readonly BookCharacterView[]; kind: "choose" }
  | { bookId: string; kind: "direct" }
  | { kind: "hidden" };

export function resolveCharacterExploreTarget({
  action,
  appearances,
  books,
  scope,
}: {
  action: CharacterExploreAction;
  appearances: readonly BookCharacterView[];
  books: readonly CharacterBookExploreSummaryView[];
  scope: CharacterRailScope;
}): CharacterExploreTarget {
  const flag = EXPLORE_FLAGS[action];
  const suitable = appearances.filter(({ bookId }) =>
    books.some((book) => book.bookId === bookId && book.graph[flag]),
  );

  if (scope.kind === "book") {
    const { bookId } = scope.appearance;
    return suitable.some((entry) => entry.bookId === bookId)
      ? { bookId, kind: "direct" }
      : { kind: "hidden" };
  }

  const [onlySuitable, ...otherSuitable] = suitable;
  if (onlySuitable === undefined) return { kind: "hidden" };
  if (otherSuitable.length === 0) return { bookId: onlySuitable.bookId, kind: "direct" };
  return { appearances: suitable, kind: "choose" };
}
