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

export function stateBookIdsOf(relationships: ImpactRelationshipSource[]): string[] {
  return [
    ...new Set(
      relationships.flatMap((relationship) => relationship.bookStates.map((state) => state.bookId)),
    ),
  ];
}

function permittedStateIdsOf(projection: RelationshipReaderProjection): Set<string> {
  const stateIds = new Set(projection.history.map((permitted) => permitted.state.id));
  if (projection.effective !== null) {
    stateIds.add(projection.effective.state.id);
  }
  return stateIds;
}
