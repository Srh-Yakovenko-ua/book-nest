import type { Nullable } from "@app/shared";

export type RelationshipAction = (relationshipId: string) => void;

export type RelationshipActions = {
  onDelete?: RelationshipDeleteAction;
  onEdit?: RelationshipAction;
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

export function hasRelationshipActions(actions: RelationshipActions): boolean {
  return actions.onDelete !== undefined || actions.onEdit !== undefined;
}
