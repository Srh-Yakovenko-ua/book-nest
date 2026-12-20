import type { BookCharacterUnlinkPreview, CharacterDeletionPreview } from "@app/shared";

import type { RelationshipBookStateSource } from "./character-relationship.mapper.js";
import type {
  RelationshipReaderContext,
  RelationshipReaderProjection,
} from "./relationship-reader-projection.js";

import { projectRelationshipForReader } from "./relationship-reader-projection.js";

export type ImpactRelationshipSource = {
  bookStates: RelationshipBookStateSource[];
  createdAt: Date;
  updatedAt: Date;
};

export type ReaderSafeRelationshipImpact = {
  bookStateCount: number;
  relationshipCount: number;
};

type DeletionRemovalKey = Exclude<keyof CharacterDeletionPreview, ImpactDescriptorKey>;

type ImpactDescriptorKey = "expectedImpact" | "hiddenScope";

type UnlinkRemovalKey = Exclude<
  keyof BookCharacterUnlinkPreview,
  "retainedRelationshipBookStateCount" | ImpactDescriptorKey
>;

export function countReaderSafeRelationships({
  context,
  relationships,
}: {
  context: RelationshipReaderContext;
  relationships: ImpactRelationshipSource[];
}): ReaderSafeRelationshipImpact {
  const projections = relationships.flatMap((relationship) => {
    const projection = projectRelationshipForReader({ context, relationship });
    return projection === null ? [] : [projection];
  });
  return {
    bookStateCount: projections.reduce(
      (total, projection) => total + permittedStateIdsOf(projection).size,
      0,
    ),
    relationshipCount: projections.length,
  };
}

export function deletionRemovalScope(
  preview: CharacterDeletionPreview,
): Record<DeletionRemovalKey, number> {
  return {
    aliasCount: preview.aliasCount,
    appearanceCount: preview.appearanceCount,
    factCount: preview.factCount,
    formCount: preview.formCount,
    groupCount: preview.groupCount,
    relationshipBookStateCount: preview.relationshipBookStateCount,
    relationshipCount: preview.relationshipCount,
    roleCount: preview.roleCount,
    tagCount: preview.tagCount,
    theoryCount: preview.theoryCount,
    unlinkedNoteCount: preview.unlinkedNoteCount,
  };
}

export function stateBookIdsOf(relationships: ImpactRelationshipSource[]): string[] {
  return [
    ...new Set(
      relationships.flatMap((relationship) => relationship.bookStates.map((state) => state.bookId)),
    ),
  ];
}

export function unlinkRemovalScope(
  preview: BookCharacterUnlinkPreview,
): Record<UnlinkRemovalKey, number> {
  return {
    aliasCount: preview.aliasCount,
    factCount: preview.factCount,
    roleCount: preview.roleCount,
    unlinkedNoteCount: preview.unlinkedNoteCount,
  };
}

function permittedStateIdsOf(projection: RelationshipReaderProjection): Set<string> {
  const stateIds = new Set(projection.history.map((permitted) => permitted.state.id));
  if (projection.effective !== null) {
    stateIds.add(projection.effective.state.id);
  }
  return stateIds;
}
