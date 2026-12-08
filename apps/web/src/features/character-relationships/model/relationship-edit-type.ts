import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";

import { isCatalogRelationshipType } from "@app/shared";

import type { CreateOrientation } from "./relationship-create-semantics";

import { CREATE_ORIENTATIONS } from "./relationship-create-semantics";
import { findRelationshipTypeOption } from "./relationship-type-options";

export type RelationshipEditRole = "answered" | "pending";

export type RelationshipEditTypePick =
  | { kind: "changed"; role: RelationshipEditRole; type: CatalogRelationshipType }
  | { kind: "unchanged" };

const STORED_ORIENTATION_ONLY = ["forward"] as const satisfies readonly CreateOrientation[];

export function toRelationshipEditOrientation(type: Nullable<RelationshipType>): CreateOrientation {
  const option = findRelationshipTypeOption(type);
  return option?.kind === "pair" && option.inverse === type ? "reverse" : "forward";
}

export function toRelationshipEditOrientations(
  type: Nullable<RelationshipType>,
): readonly CreateOrientation[] {
  return findRelationshipTypeOption(type)?.kind === "pair"
    ? CREATE_ORIENTATIONS
    : STORED_ORIENTATION_ONLY;
}

export function toRelationshipEditPairType({
  orientation,
  type,
}: {
  orientation: CreateOrientation;
  type: Nullable<RelationshipType>;
}): Nullable<CatalogRelationshipType> {
  const option = findRelationshipTypeOption(type);
  if (option?.kind !== "pair") return null;
  return orientation === "forward" ? option.type : option.inverse;
}

export function toRelationshipEditRoleType(type: RelationshipType): RelationshipType {
  return findRelationshipTypeOption(type)?.type ?? type;
}

export function toRelationshipEditTypePick({
  current,
  picked,
  stored,
}: {
  current: Nullable<RelationshipType>;
  picked: CatalogRelationshipType;
  stored: Nullable<RelationshipType>;
}): RelationshipEditTypePick {
  if (findRelationshipTypeOption(current)?.type === picked) return { kind: "unchanged" };
  if (
    stored !== null &&
    isCatalogRelationshipType(stored) &&
    findRelationshipTypeOption(stored)?.type === picked
  ) {
    return { kind: "changed", role: "answered", type: stored };
  }
  const role = findRelationshipTypeOption(picked)?.kind === "pair" ? "pending" : "answered";
  return { kind: "changed", role, type: picked };
}
