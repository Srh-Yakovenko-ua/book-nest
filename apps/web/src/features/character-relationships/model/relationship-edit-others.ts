import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";

import type { RelationshipPairIds } from "../api/use-relationship-pair";
import type {
  RelationshipCreateExistingBlock,
  RelationshipPairQueryState,
} from "./use-relationship-create-existing";

import { toRelationshipExistingBlock } from "./use-relationship-create-existing";

type EditPairEndpoints = Pick<
  CharacterRelationshipDetailsView,
  "sourceCharacterId" | "targetCharacterId"
>;

export function toRelationshipEditOthersBlock({
  editedRelationshipId,
  pair,
  query,
}: {
  editedRelationshipId: string;
  pair: RelationshipPairIds;
  query: RelationshipPairQueryState;
}): Nullable<RelationshipCreateExistingBlock> {
  return toRelationshipExistingBlock({
    pair,
    query: {
      data: query.data?.filter((item) => item.relationship.id !== editedRelationshipId),
      errorUpdateCount: query.errorUpdateCount,
      refetch: query.refetch,
      status: query.status,
    },
    records: { editableBookId: null, identity: null, selectedBookId: null },
  });
}

export function toRelationshipEditPair(original: EditPairEndpoints): RelationshipPairIds {
  return {
    participantAId: original.sourceCharacterId,
    participantBId: original.targetCharacterId,
  };
}
