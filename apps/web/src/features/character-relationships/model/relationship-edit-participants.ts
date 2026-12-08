import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";

import type { RelationshipParticipant } from "./relationship-form-schema";

export type RelationshipEditParticipantPair = {
  source: RelationshipParticipant;
  target: RelationshipParticipant;
};

export function toRelationshipEditParticipants({
  focusCharacter,
  relationship,
}: {
  focusCharacter: Nullable<RelationshipParticipant>;
  relationship: Pick<
    CharacterRelationshipDetailsView,
    "sourceCharacterId" | "sourceCharacterName" | "targetCharacterId" | "targetCharacterName"
  >;
}): RelationshipEditParticipantPair {
  return {
    source: toKnownParticipant({
      focusCharacter,
      id: relationship.sourceCharacterId,
      name: relationship.sourceCharacterName,
    }),
    target: toKnownParticipant({
      focusCharacter,
      id: relationship.targetCharacterId,
      name: relationship.targetCharacterName,
    }),
  };
}

function toKnownParticipant({
  focusCharacter,
  id,
  name,
}: {
  focusCharacter: Nullable<RelationshipParticipant>;
  id: string;
  name: string;
}): RelationshipParticipant {
  if (focusCharacter === null || focusCharacter.id !== id) return { avatarUrl: null, id, name };
  return { ...focusCharacter, id, name };
}
