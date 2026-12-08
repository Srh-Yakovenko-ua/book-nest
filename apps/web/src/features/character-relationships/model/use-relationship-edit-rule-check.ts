"use client";

import type {
  CharacterRelationshipDetailsView,
  Nullable,
  RelationshipPairRuleEdge,
  RelationshipType,
} from "@app/shared";

import { isCatalogRelationshipType } from "@app/shared";

import { useRelationshipPair } from "../api/use-relationship-pair";
import { toRelationshipEditOthersBlock, toRelationshipEditPair } from "./relationship-edit-others";
import { findRelationshipPairRuleFindings } from "./relationship-rule-findings";

export function useRelationshipEditRuleCheck({
  original,
  stored,
  type,
}: {
  original: CharacterRelationshipDetailsView;
  stored: CharacterRelationshipDetailsView;
  type: Nullable<RelationshipType>;
}) {
  const pair = toRelationshipEditPair(original);
  const pairQuery = useRelationshipPair(pair);
  const items = pairQuery.data ?? [];

  return {
    findings: findRelationshipPairRuleFindings({
      candidate: toEditRuleCandidate({ stored, type }),
      excludedRelationshipId: stored.id,
      items,
    }),
    items,
    others: toRelationshipEditOthersBlock({
      editedRelationshipId: stored.id,
      pair,
      query: pairQuery,
    }),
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
