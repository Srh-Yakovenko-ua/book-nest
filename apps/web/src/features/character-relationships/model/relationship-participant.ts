import type { BookCharacterRosterItem } from "@app/shared";

import type { RelationshipParticipant } from "./relationship-form-schema";

export function toRelationshipParticipant(item: BookCharacterRosterItem): RelationshipParticipant {
  return {
    avatarUrl: (item.portrait ?? item.avatar)?.urls.thumb ?? null,
    gender: item.gender,
    id: item.characterId,
    name: item.displayName ?? item.name,
  };
}
