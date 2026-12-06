import {
  duplicateCandidateTypes,
  isDuplicateRelationship,
  normalizeName,
  type Nullable,
  type RelationshipDuplicateCandidate,
  type RelationshipIdentity,
  type SafeRelationshipEdgeView,
} from "@app/shared";

import type { RelationshipCreateEdge } from "./relationship-create-semantics";

import { toEffectiveCreateEndpoints } from "./relationship-create-semantics";

type RelationshipPairItem = {
  relationship: SafeRelationshipEdgeView;
};

export function findRelationshipPairMatches<TItem extends RelationshipPairItem>({
  identity,
  items,
}: {
  identity: Nullable<RelationshipIdentity>;
  items: readonly TItem[];
}): TItem[] {
  if (identity === null) return [];
  return items.filter((item) => isRelationshipPairMatch({ edge: item.relationship, identity }));
}

export function isRelationshipPairMatch({
  edge,
  identity,
}: {
  edge: SafeRelationshipEdgeView;
  identity: RelationshipIdentity;
}): boolean {
  const candidate = toRelationshipDuplicateCandidate(edge);
  if (candidate === null) return false;
  const isCandidateType = duplicateCandidateTypes(identity.type).some(
    (type) => type === candidate.type,
  );
  return isCandidateType && isDuplicateRelationship({ candidate, identity });
}

export function toRelationshipCreateIdentity(edge: RelationshipCreateEdge): RelationshipIdentity {
  const { source, target } = toEffectiveCreateEndpoints(edge);
  return {
    directionality: edge.directionality,
    normalizedCustomType: edge.customName === null ? null : normalizeName(edge.customName),
    sourceCharacterId: source.id,
    targetCharacterId: target.id,
    type: edge.type,
  };
}

export function toRelationshipDuplicateCandidate(
  edge: SafeRelationshipEdgeView,
): Nullable<RelationshipDuplicateCandidate> {
  if (edge.typeHidden || edge.type === null || edge.directionality === null) return null;
  return {
    customType: edge.customType,
    directionality: edge.directionality,
    id: edge.id,
    sourceCharacterId: edge.source.id,
    targetCharacterId: edge.target.id,
    type: edge.type,
  };
}
