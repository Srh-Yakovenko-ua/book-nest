"use client";

import type {
  CharacterRelationshipScope,
  RelationshipListAuthoringActions,
} from "@/features/character-relationships";

import { RelationshipList } from "@/features/character-relationships";

type CharacterRelationshipsTabProps = {
  actions: RelationshipListAuthoringActions;
  bookOptions: readonly { id: string; title: string }[];
  scope: CharacterRelationshipScope;
};

export function CharacterRelationshipsTab({
  actions,
  bookOptions,
  scope,
}: CharacterRelationshipsTabProps) {
  return <RelationshipList bookOptions={bookOptions} scope={scope} {...actions} />;
}
