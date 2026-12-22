import type {
  CharacterRelationshipDetailsView,
  CharacterRelationshipListItemView,
  Nullable,
  SafeParticipantView,
} from "@app/shared";

import type { RelationshipParticipant } from "./relationship-form-schema";

export type RelationshipEditParticipantPair = {
  source: RelationshipParticipant;
  target: RelationshipParticipant;
};

type PairItem = Pick<CharacterRelationshipListItemView, "relationship">;

export function toRelationshipEditParticipants({
  focusCharacter,
  pairItems,
  relationship,
}: {
  focusCharacter: Nullable<RelationshipParticipant>;
  pairItems: readonly PairItem[];
  relationship: Pick<
    CharacterRelationshipDetailsView,
    "sourceCharacterId" | "sourceCharacterName" | "targetCharacterId" | "targetCharacterName"
  >;
}): RelationshipEditParticipantPair {
  const known = pairItems.flatMap(({ relationship: edge }) => [edge.source, edge.target]);
  return {
    source: toKnownParticipant({
      focusCharacter,
      id: relationship.sourceCharacterId,
      known,
      name: relationship.sourceCharacterName,
    }),
    target: toKnownParticipant({
      focusCharacter,
      id: relationship.targetCharacterId,
      known,
      name: relationship.targetCharacterName,
    }),
  };
}

function toKnownParticipant({
  focusCharacter,
  id,
  known,
  name,
}: {
  focusCharacter: Nullable<RelationshipParticipant>;
  id: string;
  known: readonly SafeParticipantView[];
  name: string;
}): RelationshipParticipant {
  if (focusCharacter !== null && focusCharacter.id === id) return { ...focusCharacter, id, name };
  const details = known.find((participant) => participant.id === id);
  return {
    avatarUrl: details?.avatar?.urls.thumb ?? null,
    gender: details?.gender ?? undefined,
    id,
    name,
  };
}
