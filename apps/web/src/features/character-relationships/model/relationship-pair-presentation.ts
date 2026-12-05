import type {
  CatalogRelationshipType,
  CharacterGraphEdgeView,
  Nullable,
  RelationshipCategory,
  RelationshipDirectionality,
  RelationshipType,
  SafeRelationshipEdgeView,
} from "@app/shared";
import type { Messages } from "next-intl";

import {
  getInverseRelationshipType,
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
} from "@app/shared";

import type { RelationshipReverseType, RelationshipSideRole } from "./relationship-side-role";

import { toTargetSideRole } from "./relationship-side-role";

export type RelationshipEdgeRole =
  RelationshipSideRole | { kind: "custom"; name: Nullable<string> };

export type RelationshipEdgeSideRole = {
  participantId: string;
  role: Nullable<RelationshipEdgeRole>;
};

export type RelationshipEdgeSideRoles = readonly [
  RelationshipEdgeSideRole,
  RelationshipEdgeSideRole,
];

export type RelationshipPairEdge = {
  category: Nullable<RelationshipCategory>;
  customType: Nullable<string>;
  directionality: Nullable<RelationshipDirectionality>;
  sourceId: string;
  targetId: string;
  type: Nullable<RelationshipType>;
  typeHidden: boolean;
};

export type RelationshipPairPresentation =
  | RelationshipPairCustom
  | RelationshipPairDirectedOneWay
  | RelationshipPairDirectedPair
  | RelationshipPairHidden
  | RelationshipPairSymmetric;

export type RelationshipPairSideRole = {
  participantId: string;
  role: RelationshipSideRole;
};

export type RelationshipPairTitleType = keyof Messages["relationships"]["pairTitles"];

export type RelationshipRoleEdge = Pick<SafeRelationshipEdgeView, "sourceLabel" | "targetLabel"> &
  RelationshipPairEdge;

type RelationshipPairCustom = {
  category: RelationshipCategory;
  directionality: Nullable<RelationshipDirectionality>;
  kind: "custom";
  name: Nullable<string>;
};

type RelationshipPairDirectedOneWay = {
  category: RelationshipCategory;
  kind: "directedOneWay";
  roles: RelationshipPairSideRoles;
  type: RelationshipReverseType;
};

type RelationshipPairDirectedPair = {
  category: RelationshipCategory;
  kind: "directedPair";
  roles: RelationshipPairSideRoles;
  titleType: RelationshipPairTitleType;
  type: RelationshipPairTitleType;
};

type RelationshipPairHidden = { kind: "hidden" };

type RelationshipPairSideRoles = readonly [RelationshipPairSideRole, RelationshipPairSideRole];

type RelationshipPairSymmetric = {
  category: RelationshipCategory;
  kind: "symmetric";
  type: RelationshipPairTitleType;
};

const TYPES_WITHOUT_PAIR_TITLE = {
  clone_of: true,
  distrusts: true,
  opposes: true,
  reincarnation_of: true,
  romantic_interest_of: true,
  trusted_by: true,
  unrequited_love_for: true,
} as const satisfies Record<Exclude<CatalogRelationshipType, RelationshipPairTitleType>, true>;

export function orderRelationshipParticipants<TParticipant extends { id: string }>({
  focusCharacterId,
  source,
  target,
}: {
  focusCharacterId: Nullable<string>;
  source: TParticipant;
  target: TParticipant;
}): readonly [TParticipant, TParticipant] {
  return source.id === focusCharacterId ? [target, source] : [source, target];
}

export function toRelationshipEdgeSideRoles({
  edge,
  firstId,
}: {
  edge: RelationshipPairEdge;
  firstId: string;
}): RelationshipEdgeSideRoles {
  const [sourceRole, targetRole] = toEndpointRoles(edge);
  const source: RelationshipEdgeSideRole = { participantId: edge.sourceId, role: sourceRole };
  const target: RelationshipEdgeSideRole = { participantId: edge.targetId, role: targetRole };
  return edge.sourceId === firstId ? [source, target] : [target, source];
}

export function toRelationshipPairEdge(
  edge: CharacterGraphEdgeView | SafeRelationshipEdgeView,
): RelationshipPairEdge {
  if ("customType" in edge) {
    return {
      category: edge.category,
      customType: edge.customType,
      directionality: edge.directionality,
      sourceId: edge.source.id,
      targetId: edge.target.id,
      type: edge.type,
      typeHidden: edge.typeHidden,
    };
  }
  return {
    category: edge.category,
    customType: null,
    directionality: edge.directionality,
    sourceId: edge.source,
    targetId: edge.target,
    type: edge.type,
    typeHidden: edge.typeHidden,
  };
}

export function toRelationshipPairPresentation({
  edge,
  firstId,
}: {
  edge: RelationshipPairEdge;
  firstId: string;
}): RelationshipPairPresentation {
  const { category, type } = edge;
  if (edge.typeHidden || type === null || category === null) return { kind: "hidden" };
  if (!isCatalogRelationshipType(type)) {
    return {
      category,
      directionality: edge.directionality,
      kind: "custom",
      name: toCustomName(edge.customType),
    };
  }
  if (!isRelationshipPairTitleType(type)) {
    return {
      category,
      kind: "directedOneWay",
      roles: toPairSideRoles({ edge, firstId, type }),
      type,
    };
  }
  if (getRelationshipTypeDirectionality(type) === "symmetric") {
    return { category, kind: "symmetric", type };
  }
  return {
    category,
    kind: "directedPair",
    roles: toPairSideRoles({ edge, firstId, type }),
    titleType: edge.sourceId === firstId ? type : toInverseTitleType(type),
    type,
  };
}

export function toRelationshipRoleEdge(
  edge: CharacterGraphEdgeView | SafeRelationshipEdgeView,
): RelationshipRoleEdge {
  return {
    ...toRelationshipPairEdge(edge),
    sourceLabel: edge.sourceLabel,
    targetLabel: edge.targetLabel,
  };
}

function isRelationshipPairTitleType(
  type: CatalogRelationshipType,
): type is RelationshipPairTitleType {
  return !Object.hasOwn(TYPES_WITHOUT_PAIR_TITLE, type);
}

function toCustomName(customType: Nullable<string>): Nullable<string> {
  const name = customType?.trim() ?? "";
  return name === "" ? null : name;
}

function toEndpointRoles(
  edge: RelationshipPairEdge,
): readonly [Nullable<RelationshipEdgeRole>, Nullable<RelationshipEdgeRole>] {
  const { type } = edge;
  if (edge.typeHidden || type === null) return [null, null];
  if (isCatalogRelationshipType(type)) return [{ kind: "type", type }, toTargetSideRole(type)];
  const custom: RelationshipEdgeRole = { kind: "custom", name: toCustomName(edge.customType) };
  return edge.directionality === "directed" ? [custom, null] : [custom, custom];
}

function toInverseTitleType(type: RelationshipPairTitleType): RelationshipPairTitleType {
  const inverse = getInverseRelationshipType(type);
  return inverse !== null && isRelationshipPairTitleType(inverse) ? inverse : type;
}

function toPairSideRoles({
  edge,
  firstId,
  type,
}: {
  edge: RelationshipPairEdge;
  firstId: string;
  type: CatalogRelationshipType;
}): RelationshipPairSideRoles {
  const source: RelationshipPairSideRole = {
    participantId: edge.sourceId,
    role: { kind: "type", type },
  };
  const target: RelationshipPairSideRole = {
    participantId: edge.targetId,
    role: toTargetSideRole(type),
  };
  return edge.sourceId === firstId ? [source, target] : [target, source];
}
