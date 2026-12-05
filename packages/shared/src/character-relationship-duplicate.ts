import {
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type RelationshipDirectionality,
  type RelationshipType,
} from "./character-relationships.js";
import { normalizeName, type Nullable } from "./common.js";

export type RelationshipDuplicateCandidate = {
  customType: Nullable<string>;
  directionality: string;
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
};

export type RelationshipIdentity = {
  directionality: RelationshipDirectionality;
  normalizedCustomType: Nullable<string>;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: RelationshipType;
};

const SYMMETRIC_DIRECTIONALITY = "symmetric" satisfies RelationshipDirectionality;

export function duplicateCandidateTypes(type: RelationshipType): RelationshipType[] {
  if (!isCatalogRelationshipType(type)) {
    return [type];
  }
  const inverse = getInverseRelationshipType(type);
  return inverse === null || inverse === type ? [type] : [type, inverse];
}

export function isDuplicateRelationship({
  candidate,
  identity,
}: {
  candidate: RelationshipDuplicateCandidate;
  identity: RelationshipIdentity;
}): boolean {
  const sameDirection =
    candidate.sourceCharacterId === identity.sourceCharacterId &&
    candidate.targetCharacterId === identity.targetCharacterId;
  const reversed =
    candidate.sourceCharacterId === identity.targetCharacterId &&
    candidate.targetCharacterId === identity.sourceCharacterId;
  if (!isCatalogRelationshipType(identity.type)) {
    const eitherSymmetric =
      identity.directionality === SYMMETRIC_DIRECTIONALITY ||
      candidate.directionality === SYMMETRIC_DIRECTIONALITY;
    return (
      candidate.type === identity.type &&
      normalizeName(candidate.customType ?? "") === (identity.normalizedCustomType ?? "") &&
      (sameDirection || (reversed && eitherSymmetric))
    );
  }
  if (sameDirection) {
    return candidate.type === identity.type;
  }
  return reversed && candidate.type === getInverseRelationshipType(identity.type);
}
