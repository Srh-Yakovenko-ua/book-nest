import { z } from "zod";

import type {
  CatalogRelationshipType,
  RelationshipDirectionality,
  RelationshipType,
} from "./character-relationships.js";
import type { Nullable } from "./common.js";

import {
  getInverseRelationshipType,
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
  RELATIONSHIP_CATEGORY_TYPES,
} from "./character-relationships.js";

export type CanonicalRelationshipPairEdge = {
  directionality: RelationshipDirectionality;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: CatalogRelationshipType;
};

export type RelationshipPairDirection = "any" | "opposite" | "same";

export type RelationshipPairRule = {
  matches: readonly RelationshipPairRuleMatch[];
  severity: RelationshipRuleSeverity;
};

export type RelationshipPairRuleEdge = {
  sourceCharacterId: string;
  targetCharacterId: string;
  type: RelationshipType;
};

export type RelationshipPairRuleExistingEdge = RelationshipPairRuleEdge & { id: string };

export type RelationshipPairRuleFinding = {
  relationshipId: string;
  rule: RelationshipPairRuleId;
  severity: RelationshipRuleSeverity;
};

export type RelationshipPairRuleMatch = {
  direction: RelationshipPairDirection;
  left: readonly CatalogRelationshipType[];
  right: readonly CatalogRelationshipType[];
};

export const RelationshipRuleSeveritySchema = z.enum(["block", "warning", "info"]);

export type RelationshipRuleSeverity = z.infer<typeof RelationshipRuleSeveritySchema>;

export const RelationshipRuleResponseSeveritySchema = RelationshipRuleSeveritySchema.exclude([
  "info",
]);

export type RelationshipRuleResponseSeverity = z.infer<
  typeof RelationshipRuleResponseSeveritySchema
>;

export const RelationshipPairRuleIdSchema = z.enum([
  "mutual_biological_parent",
  "biological_parent_full_sibling",
  "full_and_half_sibling",
  "mutual_parenthood",
  "biological_and_step_parent",
  "lineage_and_half_sibling",
  "ancestor_and_full_sibling",
  "step_parent_and_sibling",
  "lineage_and_step_sibling",
  "blood_and_step_sibling",
  "twin_and_half_sibling",
  "unrequited_but_returned",
  "mutual_command",
  "supernatural_paradox",
  "parent_implies_ancestor",
  "twin_implies_sibling",
  "relative_is_less_specific",
  "best_friend_implies_friend",
  "acquaintance_and_friend",
  "mutual_interest_covers_one_sided",
  "one_sided_interest_both_ways",
  "spouse_covers_partner",
]);

export type RelationshipPairRuleId = z.infer<typeof RelationshipPairRuleIdSchema>;

export const RelationshipRuleIdSchema = z.enum([
  ...RelationshipPairRuleIdSchema.options,
  "lineage_cycle",
]);

export type RelationshipRuleId = z.infer<typeof RelationshipRuleIdSchema>;

export const RelationshipRuleFindingSchema = z.object({
  relationshipId: z.string().nullable(),
  rule: RelationshipRuleIdSchema.nullable(),
  severity: RelationshipRuleResponseSeveritySchema,
});

export type RelationshipRuleFinding = z.infer<typeof RelationshipRuleFindingSchema>;

export const RelationshipRuleFindingsDetailsSchema = z.object({
  findings: z.array(RelationshipRuleFindingSchema).min(1),
});

export type RelationshipRuleFindingsDetails = z.infer<typeof RelationshipRuleFindingsDetailsSchema>;

const CANONICAL_DIRECTED_TYPES: ReadonlySet<CatalogRelationshipType> =
  new Set<CatalogRelationshipType>([
    "adoptive_parent_of",
    "ancestor_of",
    "betrayed",
    "biological_parent_of",
    "commander_of",
    "creator_of",
    "employer_of",
    "guardian_of",
    "healer_of",
    "hunts",
    "leader_of",
    "master_of",
    "mentor_of",
    "possesses",
    "protector_of",
    "rules_over",
    "step_parent_of",
    "summoner_of",
    "teacher_of",
  ]);

const PAIR_RULE_TYPE_SETS = {
  bloodSiblings: ["sibling_of", "half_sibling_of", "twin_of"],
  commandingHierarchies: ["commander_of", "leader_of", "employer_of", "master_of", "rules_over"],
  familyTypesBesidesRelative: RELATIONSHIP_CATEGORY_TYPES.family.filter(
    (type): type is CatalogRelationshipType =>
      isCatalogRelationshipType(type) && type !== "relative_of",
  ),
  fullSiblings: ["sibling_of", "twin_of"],
  lineage: ["biological_parent_of", "ancestor_of"],
  parenthoodBesidesBiological: ["adoptive_parent_of", "step_parent_of", "ancestor_of"],
  siblingsOfAnyKind: ["sibling_of", "half_sibling_of", "twin_of", "step_sibling_of"],
  supernaturalOrigins: ["clone_of", "reincarnation_of", "creator_of", "possesses"],
} satisfies Record<string, readonly CatalogRelationshipType[]>;

export const RELATIONSHIP_PAIR_RULES: Record<RelationshipPairRuleId, RelationshipPairRule> = {
  acquaintance_and_friend: {
    matches: [
      { direction: "any", left: ["acquaintance_of"], right: ["friend_of", "best_friend_of"] },
    ],
    severity: "info",
  },
  ancestor_and_full_sibling: {
    matches: [{ direction: "any", left: ["ancestor_of"], right: PAIR_RULE_TYPE_SETS.fullSiblings }],
    severity: "warning",
  },
  best_friend_implies_friend: {
    matches: [{ direction: "any", left: ["best_friend_of"], right: ["friend_of"] }],
    severity: "info",
  },
  biological_and_step_parent: {
    matches: [{ direction: "same", left: ["biological_parent_of"], right: ["step_parent_of"] }],
    severity: "warning",
  },
  biological_parent_full_sibling: {
    matches: [
      {
        direction: "any",
        left: ["biological_parent_of"],
        right: PAIR_RULE_TYPE_SETS.fullSiblings,
      },
    ],
    severity: "block",
  },
  blood_and_step_sibling: {
    matches: [
      { direction: "any", left: ["step_sibling_of"], right: PAIR_RULE_TYPE_SETS.bloodSiblings },
    ],
    severity: "warning",
  },
  full_and_half_sibling: {
    matches: [{ direction: "any", left: ["sibling_of"], right: ["half_sibling_of"] }],
    severity: "block",
  },
  lineage_and_half_sibling: {
    matches: [{ direction: "any", left: PAIR_RULE_TYPE_SETS.lineage, right: ["half_sibling_of"] }],
    severity: "warning",
  },
  lineage_and_step_sibling: {
    matches: [{ direction: "any", left: PAIR_RULE_TYPE_SETS.lineage, right: ["step_sibling_of"] }],
    severity: "warning",
  },
  mutual_biological_parent: {
    matches: [
      { direction: "opposite", left: ["biological_parent_of"], right: ["biological_parent_of"] },
    ],
    severity: "block",
  },
  mutual_command: {
    matches: eachTypeAgainstItself({
      direction: "opposite",
      types: PAIR_RULE_TYPE_SETS.commandingHierarchies,
    }),
    severity: "warning",
  },
  mutual_interest_covers_one_sided: {
    matches: [
      { direction: "any", left: ["mutual_romantic_interest"], right: ["romantic_interest_of"] },
    ],
    severity: "info",
  },
  mutual_parenthood: {
    matches: [
      {
        direction: "opposite",
        left: ["biological_parent_of"],
        right: PAIR_RULE_TYPE_SETS.parenthoodBesidesBiological,
      },
      {
        direction: "opposite",
        left: PAIR_RULE_TYPE_SETS.parenthoodBesidesBiological,
        right: PAIR_RULE_TYPE_SETS.parenthoodBesidesBiological,
      },
    ],
    severity: "warning",
  },
  one_sided_interest_both_ways: {
    matches: [
      { direction: "opposite", left: ["romantic_interest_of"], right: ["romantic_interest_of"] },
    ],
    severity: "info",
  },
  parent_implies_ancestor: {
    matches: [{ direction: "same", left: ["biological_parent_of"], right: ["ancestor_of"] }],
    severity: "info",
  },
  relative_is_less_specific: {
    matches: [
      {
        direction: "any",
        left: ["relative_of"],
        right: PAIR_RULE_TYPE_SETS.familyTypesBesidesRelative,
      },
    ],
    severity: "info",
  },
  spouse_covers_partner: {
    matches: [{ direction: "any", left: ["spouse_of"], right: ["partner_of"] }],
    severity: "info",
  },
  step_parent_and_sibling: {
    matches: [
      { direction: "any", left: ["step_parent_of"], right: PAIR_RULE_TYPE_SETS.siblingsOfAnyKind },
    ],
    severity: "warning",
  },
  supernatural_paradox: {
    matches: eachTypeAgainstItself({
      direction: "opposite",
      types: PAIR_RULE_TYPE_SETS.supernaturalOrigins,
    }),
    severity: "warning",
  },
  twin_and_half_sibling: {
    matches: [{ direction: "any", left: ["twin_of"], right: ["half_sibling_of"] }],
    severity: "warning",
  },
  twin_implies_sibling: {
    matches: [{ direction: "any", left: ["twin_of"], right: ["sibling_of"] }],
    severity: "info",
  },
  unrequited_but_returned: {
    matches: [
      { direction: "any", left: ["unrequited_love_for"], right: ["mutual_romantic_interest"] },
      { direction: "same", left: ["unrequited_love_for"], right: ["romantic_interest_of"] },
      { direction: "opposite", left: ["unrequited_love_for"], right: ["unrequited_love_for"] },
    ],
    severity: "warning",
  },
};

export function compareRelationshipRuleSeverity(
  left: RelationshipRuleSeverity,
  right: RelationshipRuleSeverity,
): number {
  const order = RelationshipRuleSeveritySchema.options;
  return order.indexOf(left) - order.indexOf(right);
}

export function evaluateRelationshipPairRules({
  candidate,
  existing,
}: {
  candidate: RelationshipPairRuleEdge;
  existing: readonly RelationshipPairRuleExistingEdge[];
}): RelationshipPairRuleFinding[] {
  const canonicalCandidate = normalizeRelationshipPairEdge(candidate);
  if (canonicalCandidate === null) {
    return [];
  }
  const findings: RelationshipPairRuleFinding[] = [];
  for (const relationship of existing) {
    const canonicalExisting = normalizeRelationshipPairEdge(relationship);
    if (
      canonicalExisting === null ||
      !connectsSamePair({ first: canonicalCandidate, second: canonicalExisting })
    ) {
      continue;
    }
    for (const ruleId of RelationshipPairRuleIdSchema.options) {
      const { matches, severity } = RELATIONSHIP_PAIR_RULES[ruleId];
      const matched = matches.some((match) =>
        matchesPairRule({ candidate: canonicalCandidate, existing: canonicalExisting, match }),
      );
      if (matched) {
        findings.push({ relationshipId: relationship.id, rule: ruleId, severity });
      }
    }
  }
  return findings.sort((left, right) =>
    compareRelationshipRuleSeverity(left.severity, right.severity),
  );
}

export function normalizeRelationshipPairEdge(
  edge: RelationshipPairRuleEdge,
): Nullable<CanonicalRelationshipPairEdge> {
  if (!isCatalogRelationshipType(edge.type)) {
    return null;
  }
  const directionality = getRelationshipTypeDirectionality(edge.type);
  const inverse = getInverseRelationshipType(edge.type);
  if (inverse !== null && CANONICAL_DIRECTED_TYPES.has(inverse)) {
    return {
      directionality,
      sourceCharacterId: edge.targetCharacterId,
      targetCharacterId: edge.sourceCharacterId,
      type: inverse,
    };
  }
  return {
    directionality,
    sourceCharacterId: edge.sourceCharacterId,
    targetCharacterId: edge.targetCharacterId,
    type: edge.type,
  };
}

function connectsSamePair({
  first,
  second,
}: {
  first: CanonicalRelationshipPairEdge;
  second: CanonicalRelationshipPairEdge;
}): boolean {
  const sameOrder =
    first.sourceCharacterId === second.sourceCharacterId &&
    first.targetCharacterId === second.targetCharacterId;
  const reversed =
    first.sourceCharacterId === second.targetCharacterId &&
    first.targetCharacterId === second.sourceCharacterId;
  return sameOrder || reversed;
}

function eachTypeAgainstItself({
  direction,
  types,
}: {
  direction: RelationshipPairDirection;
  types: readonly CatalogRelationshipType[];
}): RelationshipPairRuleMatch[] {
  return types.map((type) => ({ direction, left: [type], right: [type] }));
}

function matchesDirection({
  candidate,
  direction,
  existing,
}: {
  candidate: CanonicalRelationshipPairEdge;
  direction: RelationshipPairDirection;
  existing: CanonicalRelationshipPairEdge;
}): boolean {
  if (direction === "any") {
    return true;
  }
  if (candidate.directionality !== "directed" || existing.directionality !== "directed") {
    return false;
  }
  const sameDirection = candidate.sourceCharacterId === existing.sourceCharacterId;
  return direction === "same" ? sameDirection : !sameDirection;
}

function matchesPairRule({
  candidate,
  existing,
  match,
}: {
  candidate: CanonicalRelationshipPairEdge;
  existing: CanonicalRelationshipPairEdge;
  match: RelationshipPairRuleMatch;
}): boolean {
  const typesMatch =
    (match.left.includes(candidate.type) && match.right.includes(existing.type)) ||
    (match.left.includes(existing.type) && match.right.includes(candidate.type));
  return typesMatch && matchesDirection({ candidate, direction: match.direction, existing });
}
