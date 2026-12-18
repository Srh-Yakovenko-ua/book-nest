import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";

import type { RelationshipBookDetails } from "./relationship-adapter";

export function ownBookDetailsOf({
  contextBookId,
  item,
}: {
  contextBookId: Nullable<string>;
  item: CharacterRelationshipListItemView;
}): Nullable<RelationshipBookDetails> {
  const state = item.effectiveState;
  if (state === null || contextBookId === null || state.bookId !== contextBookId) return null;
  return { bookId: state.bookId, bookTitle: state.bookTitle };
}
