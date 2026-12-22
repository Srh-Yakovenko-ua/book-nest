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
  sourceCharacterId,
  stored,
  type,
}: {
  original: CharacterRelationshipDetailsView;
  sourceCharacterId: string;
  stored: CharacterRelationshipDetailsView;
  type: Nullable<RelationshipType>;
}) {
  const pair = toRelationshipEditPair(original);
  const pairQuery = useRelationshipPair(pair);
  const items = pairQuery.data ?? [];

  return {
    findings: findRelationshipPairRuleFindings({
      candidate: toEditRuleCandidate({ sourceCharacterId, stored, type }),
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
  sourceCharacterId,
  stored,
  type,
}: {
  sourceCharacterId: string;
  stored: CharacterRelationshipDetailsView;
  type: Nullable<RelationshipType>;
}): Nullable<RelationshipPairRuleEdge> {
  if (type === null || !isCatalogRelationshipType(type)) return null;
  const isSourceKept = sourceCharacterId === stored.sourceCharacterId;
  if (isSourceKept && type === stored.type) return null;
  return {
    sourceCharacterId,
    targetCharacterId: isSourceKept ? stored.targetCharacterId : stored.sourceCharacterId,
    type,
  };
}
