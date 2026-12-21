import type { CharacterRelationshipDetailsView, Nullable, RelationshipIdentity } from "@app/shared";

import { duplicateCandidateTypes, isDuplicateRelationship } from "@app/shared";

import type { CharacterRelationshipsControllerListOwnedParams } from "@/shared/api/generated/model";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipScope } from "./relationship-scope";

import { toRelationshipSpoilerSummary } from "./relationship-spoiler-summary";

export type OwnedRelationshipAnchor =
  { bookId: string; kind: "book" } | { characterId: string; kind: "character" };

export type OwnedRelationshipsFilter = Omit<
  CharacterRelationshipsControllerListOwnedParams,
  "pageNumber" | "pageSize"
>;

export type RelationshipOwnerManagement = {
  anchor: OwnedRelationshipAnchor;
  isActive: boolean;
  manageButtonId: string;
  onManage: () => void;
  onReturn: () => void;
};

export function findOwnedRelationshipDuplicate({
  identity,
  items,
}: {
  identity: RelationshipIdentity;
  items: readonly CharacterRelationshipDetailsView[];
}): Nullable<CharacterRelationshipDetailsView> {
  const matches = items.filter((item) => {
    if (item.type === null) return false;
    return isDuplicateRelationship({
      candidate: {
        customType: item.customType,
        directionality: item.directionality,
        id: item.id,
        sourceCharacterId: item.sourceCharacterId,
        targetCharacterId: item.targetCharacterId,
        type: item.type,
      },
      identity,
    });
  });
  const [onlyMatch, ...otherMatches] = matches;
  return onlyMatch === undefined || otherMatches.length > 0 ? null : onlyMatch;
}

export function toOwnedDuplicateFilter(identity: RelationshipIdentity): OwnedRelationshipsFilter {
  return {
    characterId: identity.sourceCharacterId,
    otherCharacterId: identity.targetCharacterId,
    relationshipTypes: duplicateCandidateTypes(identity.type),
  };
}

export function toOwnedRelationshipAnchor(
  scope: RelationshipScope,
): Nullable<OwnedRelationshipAnchor> {
  switch (scope.kind) {
    case "book":
      return { bookId: scope.bookId, kind: "book" };
    case "character":
      return { characterId: scope.characterId, kind: "character" };
    case "series":
      return scope.contextBookId === null ? null : { bookId: scope.contextBookId, kind: "book" };
    default:
      return assertNever(scope);
  }
}

export function toOwnedRelationshipsFilter(
  anchor: OwnedRelationshipAnchor,
): OwnedRelationshipsFilter {
  switch (anchor.kind) {
    case "book":
      return { bookId: anchor.bookId };
    case "character":
      return { characterId: anchor.characterId };
    default:
      return assertNever(anchor);
  }
}

export function toOwnedRelationshipSpoilerSummary(item: CharacterRelationshipDetailsView) {
  return toRelationshipSpoilerSummary({
    hideRelationshipAsSpoiler: item.bookStates.some((state) => state.hideRelationshipAsSpoiler),
    isDescriptionSpoiler: item.bookStates.some((state) => state.isDescriptionSpoiler),
    isTypeSpoiler: item.bookStates.some((state) => state.isTypeSpoiler),
  });
}
