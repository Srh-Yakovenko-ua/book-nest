import type { RelationshipRuleFinding } from "@app/shared";

import {
  compareRelationshipRuleSeverity,
  evaluateRelationshipPairRules,
  RelationshipTypeSchema,
} from "@app/shared";

import type { RelationshipEdgeEndpoints } from "./character-relationship-graph.js";

import { detectLineageCycleFindings } from "./character-relationship-graph.js";

export type LineageEdgeSource = {
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
};

export type PairRelationshipRuleSource = {
  bookStates: { isTypeSpoiler: boolean }[];
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
};

export function collectRelationshipRuleFindings({
  candidate,
  lineageEdges,
  pairRelationships,
}: {
  candidate: RelationshipEdgeEndpoints;
  lineageEdges: LineageEdgeSource[];
  pairRelationships: PairRelationshipRuleSource[];
}): RelationshipRuleFinding[] {
  const typeSpoilerRelationshipIds = new Set(
    pairRelationships
      .filter((relationship) => relationship.bookStates.some((state) => state.isTypeSpoiler))
      .map((relationship) => relationship.id),
  );
  const pairFindings = evaluateRelationshipPairRules({
    candidate,
    existing: pairRelationships.map((relationship) => ({
      id: relationship.id,
      sourceCharacterId: relationship.sourceCharacterId,
      targetCharacterId: relationship.targetCharacterId,
      type: RelationshipTypeSchema.parse(relationship.type),
    })),
  }).flatMap((finding): RelationshipRuleFinding[] =>
    finding.severity === "info"
      ? []
      : [
          {
            relationshipId: finding.relationshipId,
            rule: typeSpoilerRelationshipIds.has(finding.relationshipId) ? null : finding.rule,
            severity: finding.severity,
          },
        ],
  );
  const cycleFindings = detectLineageCycleFindings({
    candidate,
    existingEdges: lineageEdges.map((edge) => ({
      sourceCharacterId: edge.sourceCharacterId,
      targetCharacterId: edge.targetCharacterId,
      type: RelationshipTypeSchema.parse(edge.type),
    })),
  });
  return [...pairFindings, ...cycleFindings].sort((left, right) =>
    compareRelationshipRuleSeverity(left.severity, right.severity),
  );
}
