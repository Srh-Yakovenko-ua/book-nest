import type { Nullable } from "@app/shared";

export type RelationshipAction = (relationshipId: string) => void;

export type RelationshipActions = {
  onDelete?: RelationshipDeleteAction;
  onEdit?: RelationshipEditAction;
  onRemoveBookDetails?: RelationshipRemoveBookDetailsAction;
};

export type RelationshipBookDetails = {
  bookId: string;
  bookTitle: string;
};

export type RelationshipBookOption = {
  id: string;
  title: string;
};

export type RelationshipDeleteAction = (
  relationshipId: string,
  options?: RelationshipDeleteOptions,
) => void;

export type RelationshipDeleteOptions = {
  onCloseAutoFocus: (event: Event) => void;
};

export type RelationshipDetailsOpener = (target: RelationshipDetailsTarget) => void;

export type RelationshipDetailsTarget = {
  bookId: Nullable<string>;
  relationshipId: string;
  returnFocusTo: Nullable<HTMLElement>;
};

export type RelationshipEditAction = (
  relationshipId: string,
  options: RelationshipEditOptions,
) => void;

export type RelationshipEditOptions = {
  hasHiddenValues: boolean;
  returnFocusTo?: Nullable<HTMLElement>;
};

export type RelationshipRemoveBookDetailsAction = (
  target: RelationshipBookDetails & { relationshipId: string },
) => void;

export function hasRelationshipActions(actions: RelationshipActions): boolean {
  return actions.onDelete !== undefined || actions.onEdit !== undefined;
}
