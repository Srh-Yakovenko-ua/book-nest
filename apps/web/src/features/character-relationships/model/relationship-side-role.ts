import type { Messages } from "next-intl";

import {
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type RelationshipType,
} from "@app/shared";

export type RelationshipReverseType = keyof Messages["relationships"]["reverseTypes"];

export type RelationshipSideRole =
  { kind: "targetSide"; type: RelationshipReverseType } | { kind: "type"; type: RelationshipType };

export function toTargetSideRole(type: RelationshipType): RelationshipSideRole {
  if (!isCatalogRelationshipType(type)) return { kind: "type", type };
  if (hasRelationshipReverseLabel(type)) return { kind: "targetSide", type };
  return { kind: "type", type: getInverseRelationshipType(type) ?? type };
}

function hasRelationshipReverseLabel(type: RelationshipType): type is RelationshipReverseType {
  return isCatalogRelationshipType(type) && getInverseRelationshipType(type) === null;
}
