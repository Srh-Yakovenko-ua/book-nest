import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";

import { hasRelationshipItemHiddenValues } from "./relationship-reveal";

export type RelationshipExistingAction =
  | { bookId: Nullable<string>; kind: "openDetails"; relationshipId: string }
  | {
      bookId: string;
      hasHiddenValues: boolean;
      kind: "addBookDetails";
      relationshipId: string;
    }
  | { kind: "editOwned"; relationshipId: string }
  | { kind: "manageRecords" };

export type RelationshipExistingActionHandler = (action: RelationshipExistingAction) => void;

export type RelationshipExistingNavigation = {
  action: RelationshipExistingAction;
  hasUnsavedDetails: boolean;
};

export type RelationshipExistingNavigationHandler = (
  navigation: RelationshipExistingNavigation,
) => void;

export function hasRelationshipBookState({
  bookId,
  item,
}: {
  bookId: string;
  item: CharacterRelationshipListItemView;
}): boolean {
  return (
    item.effectiveState?.bookId === bookId ||
    item.bookSummaries.some((state) => state.bookId === bookId)
  );
}

export function toRelationshipExistingActions({
  editableBookId,
  item,
  selectedBookId,
}: {
  editableBookId: Nullable<string>;
  item: CharacterRelationshipListItemView;
  selectedBookId: Nullable<string>;
}): readonly RelationshipExistingAction[] {
  const relationshipId = item.relationship.id;
  const openDetails: RelationshipExistingAction = {
    bookId: toDetailsBookId({ item, selectedBookId }),
    kind: "openDetails",
    relationshipId,
  };
  if (editableBookId === null || hasRelationshipBookState({ bookId: editableBookId, item })) {
    return [openDetails];
  }
  return [
    openDetails,
    {
      bookId: editableBookId,
      hasHiddenValues: hasRelationshipItemHiddenValues(item),
      kind: "addBookDetails",
      relationshipId,
    },
  ];
}

function toDetailsBookId({
  item,
  selectedBookId,
}: {
  item: CharacterRelationshipListItemView;
  selectedBookId: Nullable<string>;
}): Nullable<string> {
  if (selectedBookId === null) return null;
  return hasRelationshipBookState({ bookId: selectedBookId, item }) ? selectedBookId : null;
}
