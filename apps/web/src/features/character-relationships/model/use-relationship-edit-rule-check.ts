"use client";

import type {
  CharacterRelationshipDetailsView,
  Nullable,
  RelationshipPairRuleEdge,
  RelationshipType,
} from "@app/shared";

import { isCatalogRelationshipType } from "@app/shared";

import { useRelationshipPair } from "../api/use-relationship-pair";
import { findRelationshipPairRuleFindings } from "./relationship-rule-findings";

export function useRelationshipEditRuleCheck({
  stored,
  type,
}: {
  stored: CharacterRelationshipDetailsView;
  type: Nullable<RelationshipType>;
}) {
  const candidate = toEditRuleCandidate({ stored, type });
  const pairQuery = useRelationshipPair(
    candidate === null
      ? null
      : { participantAId: stored.sourceCharacterId, participantBId: stored.targetCharacterId },
  );
  const items = pairQuery.data ?? [];

  return {
    findings: findRelationshipPairRuleFindings({
      candidate,
      excludedRelationshipId: stored.id,
      items,
    }),
    items,
  };
}

function toEditRuleCandidate({
  stored,
  type,
}: {
  stored: CharacterRelationshipDetailsView;
  type: Nullable<RelationshipType>;
}): Nullable<RelationshipPairRuleEdge> {
  if (type === null || type === stored.type || !isCatalogRelationshipType(type)) return null;
  return {
    sourceCharacterId: stored.sourceCharacterId,
    targetCharacterId: stored.targetCharacterId,
    type,
  };
}
