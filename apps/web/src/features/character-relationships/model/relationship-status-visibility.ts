import type { Nullable, RelationshipBookStateStatus, RelationshipType } from "@app/shared";

const RELATIONSHIP_STATUS_VISIBILITY = {
  activeImpliedByType: [
    "ancestor_of",
    "biological_child_of",
    "biological_parent_of",
    "descendant_of",
    "half_sibling_of",
    "sibling_of",
    "twin_of",
  ],
} as const satisfies { activeImpliedByType: readonly RelationshipType[] };

export function toVisibleRelationshipStatus({
  status,
  type,
  typeHidden,
}: {
  status: Nullable<RelationshipBookStateStatus>;
  type: Nullable<RelationshipType>;
  typeHidden: boolean;
}): Nullable<RelationshipBookStateStatus> {
  if (status !== "active" || typeHidden || type === null) return status;
  return isActiveImpliedByType(type) ? null : status;
}

function isActiveImpliedByType(type: RelationshipType): boolean {
  const activeImpliedByType: readonly RelationshipType[] =
    RELATIONSHIP_STATUS_VISIBILITY.activeImpliedByType;
  return activeImpliedByType.includes(type);
}
