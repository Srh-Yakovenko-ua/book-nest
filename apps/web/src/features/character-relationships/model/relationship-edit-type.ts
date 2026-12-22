import type {
  CatalogRelationshipType,
  Nullable,
  RelationshipDirectionality,
  RelationshipType,
} from "@app/shared";

import { isCatalogRelationshipType } from "@app/shared";

import type { CreateOrientation } from "./relationship-create-semantics";

import { findRelationshipTypeOption } from "./relationship-type-options";

export type RelationshipEditEndpointIds = {
  sourceCharacterId: string;
  targetCharacterId: string;
};

export type RelationshipEditRole = "answered" | "pending";

export type RelationshipEditRoleChange =
  { kind: "source"; sourceCharacterId: string } | { kind: "type"; type: CatalogRelationshipType };

export type RelationshipEditTypePick =
  | { kind: "changed"; role: RelationshipEditRole; type: CatalogRelationshipType }
  | { kind: "unchanged" };

export function toRelationshipEditCustomRole({
  directionality,
  storedType,
}: {
  directionality: RelationshipDirectionality;
  storedType: Nullable<RelationshipType>;
}): RelationshipEditRole {
  return storedType === "custom" || directionality === "symmetric" ? "answered" : "pending";
}

export function toRelationshipEditOrientation({
  participants,
  sourceCharacterId,
  type,
}: {
  participants: RelationshipEditEndpointIds;
  sourceCharacterId: string;
  type: Nullable<RelationshipType>;
}): CreateOrientation {
  const option = findRelationshipTypeOption(type);
  const isInverseMember = option?.kind === "pair" && option.inverse === type;
  const isFirstSource = sourceCharacterId === participants.sourceCharacterId;
  return isInverseMember === isFirstSource ? "reverse" : "forward";
}

export function toRelationshipEditRoleChange({
  orientation,
  participants,
  storedSourceId,
  type,
}: {
  orientation: CreateOrientation;
  participants: RelationshipEditEndpointIds;
  storedSourceId: string;
  type: Nullable<RelationshipType>;
}): RelationshipEditRoleChange {
  const roleHolderId =
    orientation === "forward" ? participants.sourceCharacterId : participants.targetCharacterId;
  const option = findRelationshipTypeOption(type);
  if (option?.kind !== "pair") return { kind: "source", sourceCharacterId: roleHolderId };
  return { kind: "type", type: roleHolderId === storedSourceId ? option.type : option.inverse };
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
  const role = findRelationshipTypeOption(picked)?.kind === "symmetric" ? "answered" : "pending";
  return { kind: "changed", role, type: picked };
}
