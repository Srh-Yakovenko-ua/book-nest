import type { Nullable, RelationshipBookStateStatus, RelationshipType } from "@app/shared";

import { toRelationshipKinship } from "./relationship-kinship";

export function toVisibleRelationshipStatus({
  status,
  type,
  typeHidden,
}: {
  status: Nullable<RelationshipBookStateStatus>;
  type: Nullable<RelationshipType>;
  typeHidden: boolean;
}): Nullable<RelationshipBookStateStatus> {
  if (status !== "active" || typeHidden) return status;
  return toRelationshipKinship(type) === "blood" ? null : status;
}
