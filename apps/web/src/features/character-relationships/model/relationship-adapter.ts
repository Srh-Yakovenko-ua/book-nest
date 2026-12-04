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

export function hasRelationshipActions(actions: RelationshipActions): boolean {
  return actions.onDelete !== undefined || actions.onEdit !== undefined;
}
