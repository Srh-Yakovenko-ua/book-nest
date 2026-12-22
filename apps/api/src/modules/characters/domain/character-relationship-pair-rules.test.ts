import type {
  RelationshipPairRuleEdge,
  RelationshipPairRuleFinding,
  RelationshipPairRuleId,
  RelationshipRuleSeverity,
  RelationshipType,
} from "@app/shared";

import {
  evaluateRelationshipPairRules,
  normalizeRelationshipPairEdge,
  RELATIONSHIP_PAIR_RULES,
} from "@app/shared";
import { describe, expect, it } from "vitest";

type PairCase = {
  first: RelationshipPairRuleEdge;
  label: string;
  second: RelationshipPairRuleEdge;
};

type RuleCase = PairCase & { rule: RelationshipPairRuleId };

const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const EXISTING_ID = "existing";

function evaluateAgainst({
  candidate,
  existing,
}: {
  candidate: RelationshipPairRuleEdge;
  existing: RelationshipPairRuleEdge;
}): RelationshipPairRuleFinding[] {
  return evaluateRelationshipPairRules({ candidate, existing: [{ ...existing, id: EXISTING_ID }] });
}

function fromAliceToBob(type: RelationshipType): RelationshipPairRuleEdge {
  return { sourceCharacterId: ALICE, targetCharacterId: BOB, type };
}

function fromBobToAlice(type: RelationshipType): RelationshipPairRuleEdge {
  return { sourceCharacterId: BOB, targetCharacterId: ALICE, type };
}

const BLOCK_CASES: RuleCase[] = [
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "two characters who are each other's biological parent",
    rule: "mutual_biological_parent",
    second: fromBobToAlice("biological_parent_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also the biological child",
    rule: "mutual_biological_parent",
    second: fromAliceToBob("biological_child_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also a full sibling",
    rule: "biological_parent_full_sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromBobToAlice("biological_child_of"),
    label: "a biological parent who is also a twin",
    rule: "biological_parent_full_sibling",
    second: fromBobToAlice("twin_of"),
  },
  {
    first: fromAliceToBob("sibling_of"),
    label: "a full sibling who is also a half sibling",
    rule: "full_and_half_sibling",
    second: fromBobToAlice("half_sibling_of"),
  },
];

const WARNING_CASES: RuleCase[] = [
  {
    first: fromAliceToBob("adoptive_parent_of"),
    label: "two characters who adopted each other",
    rule: "mutual_parenthood",
    second: fromBobToAlice("adoptive_parent_of"),
  },
  {
    first: fromAliceToBob("step_parent_of"),
    label: "a step parent who is also the step child",
    rule: "mutual_parenthood",
    second: fromAliceToBob("step_child_of"),
  },
  {
    first: fromAliceToBob("ancestor_of"),
    label: "an ancestor who is also the descendant",
    rule: "mutual_parenthood",
    second: fromAliceToBob("descendant_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent adopted by the child",
    rule: "mutual_parenthood",
    second: fromBobToAlice("adoptive_parent_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent whose child is their ancestor",
    rule: "mutual_parenthood",
    second: fromBobToAlice("ancestor_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also the step parent",
    rule: "biological_and_step_parent",
    second: fromAliceToBob("step_parent_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent whose child is their step child",
    rule: "biological_and_step_parent",
    second: fromBobToAlice("step_child_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also a half sibling",
    rule: "lineage_and_half_sibling",
    second: fromAliceToBob("half_sibling_of"),
  },
  {
    first: fromAliceToBob("ancestor_of"),
    label: "an ancestor who is also a half sibling",
    rule: "lineage_and_half_sibling",
    second: fromBobToAlice("half_sibling_of"),
  },
  {
    first: fromAliceToBob("ancestor_of"),
    label: "an ancestor who is also a full sibling",
    rule: "ancestor_and_full_sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromBobToAlice("descendant_of"),
    label: "an ancestor who is also a twin",
    rule: "ancestor_and_full_sibling",
    second: fromAliceToBob("twin_of"),
  },
  {
    first: fromAliceToBob("step_parent_of"),
    label: "a step parent who is also a full sibling",
    rule: "step_parent_and_sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromAliceToBob("step_parent_of"),
    label: "a step parent who is also a half sibling",
    rule: "step_parent_and_sibling",
    second: fromAliceToBob("half_sibling_of"),
  },
  {
    first: fromBobToAlice("step_child_of"),
    label: "a step parent who is also a twin",
    rule: "step_parent_and_sibling",
    second: fromAliceToBob("twin_of"),
  },
  {
    first: fromAliceToBob("step_parent_of"),
    label: "a step parent who is also a step sibling",
    rule: "step_parent_and_sibling",
    second: fromBobToAlice("step_sibling_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also a step sibling",
    rule: "lineage_and_step_sibling",
    second: fromAliceToBob("step_sibling_of"),
  },
  {
    first: fromAliceToBob("ancestor_of"),
    label: "an ancestor who is also a step sibling",
    rule: "lineage_and_step_sibling",
    second: fromAliceToBob("step_sibling_of"),
  },
  {
    first: fromAliceToBob("step_sibling_of"),
    label: "a step sibling who is also a full sibling",
    rule: "blood_and_step_sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromAliceToBob("step_sibling_of"),
    label: "a step sibling who is also a half sibling",
    rule: "blood_and_step_sibling",
    second: fromBobToAlice("half_sibling_of"),
  },
  {
    first: fromAliceToBob("step_sibling_of"),
    label: "a step sibling who is also a twin",
    rule: "blood_and_step_sibling",
    second: fromAliceToBob("twin_of"),
  },
  {
    first: fromAliceToBob("twin_of"),
    label: "a twin who is also a half sibling",
    rule: "twin_and_half_sibling",
    second: fromAliceToBob("half_sibling_of"),
  },
  {
    first: fromAliceToBob("unrequited_love_for"),
    label: "an unrequited love that is also a mutual interest",
    rule: "unrequited_but_returned",
    second: fromBobToAlice("mutual_romantic_interest"),
  },
  {
    first: fromAliceToBob("unrequited_love_for"),
    label: "an unrequited love whose lover is the other's romantic interest",
    rule: "unrequited_but_returned",
    second: fromAliceToBob("romantic_interest_of"),
  },
  {
    first: fromAliceToBob("unrequited_love_for"),
    label: "two unrequited loves for each other",
    rule: "unrequited_but_returned",
    second: fromBobToAlice("unrequited_love_for"),
  },
  {
    first: fromAliceToBob("commander_of"),
    label: "two characters who command each other",
    rule: "mutual_command",
    second: fromBobToAlice("commander_of"),
  },
  {
    first: fromAliceToBob("commander_of"),
    label: "a commander who serves under the subordinate",
    rule: "mutual_command",
    second: fromAliceToBob("serves_under"),
  },
  {
    first: fromAliceToBob("leader_of"),
    label: "two characters who lead each other",
    rule: "mutual_command",
    second: fromBobToAlice("leader_of"),
  },
  {
    first: fromAliceToBob("employer_of"),
    label: "two characters who employ each other",
    rule: "mutual_command",
    second: fromBobToAlice("employer_of"),
  },
  {
    first: fromAliceToBob("master_of"),
    label: "two characters who are each other's master",
    rule: "mutual_command",
    second: fromBobToAlice("master_of"),
  },
  {
    first: fromAliceToBob("rules_over"),
    label: "two characters who rule over each other",
    rule: "mutual_command",
    second: fromBobToAlice("rules_over"),
  },
  {
    first: fromAliceToBob("clone_of"),
    label: "two characters who are each other's clone",
    rule: "supernatural_paradox",
    second: fromBobToAlice("clone_of"),
  },
  {
    first: fromAliceToBob("reincarnation_of"),
    label: "two characters who are each other's past life",
    rule: "supernatural_paradox",
    second: fromBobToAlice("reincarnation_of"),
  },
  {
    first: fromAliceToBob("creator_of"),
    label: "two characters who created each other",
    rule: "supernatural_paradox",
    second: fromBobToAlice("creator_of"),
  },
  {
    first: fromAliceToBob("creator_of"),
    label: "a creator who is also the creation",
    rule: "supernatural_paradox",
    second: fromAliceToBob("creation_of"),
  },
  {
    first: fromAliceToBob("possesses"),
    label: "two characters who possess each other",
    rule: "supernatural_paradox",
    second: fromBobToAlice("possesses"),
  },
];

const INFO_CASES: RuleCase[] = [
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who is also the ancestor",
    rule: "parent_implies_ancestor",
    second: fromAliceToBob("ancestor_of"),
  },
  {
    first: fromBobToAlice("biological_child_of"),
    label: "a biological child who is also the descendant",
    rule: "parent_implies_ancestor",
    second: fromBobToAlice("descendant_of"),
  },
  {
    first: fromAliceToBob("twin_of"),
    label: "twins who are also siblings",
    rule: "twin_implies_sibling",
    second: fromBobToAlice("sibling_of"),
  },
  {
    first: fromAliceToBob("best_friend_of"),
    label: "best friends who are also friends",
    rule: "best_friend_implies_friend",
    second: fromAliceToBob("friend_of"),
  },
  {
    first: fromAliceToBob("acquaintance_of"),
    label: "acquaintances who are also friends",
    rule: "acquaintance_and_friend",
    second: fromAliceToBob("friend_of"),
  },
  {
    first: fromAliceToBob("acquaintance_of"),
    label: "acquaintances who are also best friends",
    rule: "acquaintance_and_friend",
    second: fromBobToAlice("best_friend_of"),
  },
  {
    first: fromAliceToBob("mutual_romantic_interest"),
    label: "a mutual interest that is also a one-sided interest",
    rule: "mutual_interest_covers_one_sided",
    second: fromBobToAlice("romantic_interest_of"),
  },
  {
    first: fromAliceToBob("romantic_interest_of"),
    label: "two one-sided interests in each other",
    rule: "one_sided_interest_both_ways",
    second: fromBobToAlice("romantic_interest_of"),
  },
  {
    first: fromAliceToBob("spouse_of"),
    label: "spouses who are also partners",
    rule: "spouse_covers_partner",
    second: fromAliceToBob("partner_of"),
  },
];

const OTHER_FAMILY_TYPES: RelationshipType[] = [
  "biological_parent_of",
  "biological_child_of",
  "adoptive_parent_of",
  "adoptive_child_of",
  "step_parent_of",
  "step_child_of",
  "guardian_of",
  "ward_of",
  "ancestor_of",
  "descendant_of",
  "sibling_of",
  "half_sibling_of",
  "step_sibling_of",
  "twin_of",
  "spouse_of",
  "ex_spouse_of",
];

const COMPATIBLE_CASES: PairCase[] = [
  {
    first: fromAliceToBob("friend_of"),
    label: "friends who are also enemies",
    second: fromAliceToBob("enemy_of"),
  },
  {
    first: fromAliceToBob("ally_of"),
    label: "allies who are also enemies",
    second: fromAliceToBob("enemy_of"),
  },
  {
    first: fromAliceToBob("ally_of"),
    label: "allies who are also feuding",
    second: fromAliceToBob("feud_with"),
  },
  {
    first: fromAliceToBob("trusted_by"),
    label: "trust and distrust between the same characters",
    second: fromAliceToBob("distrusts"),
  },
  {
    first: fromAliceToBob("friend_of"),
    label: "a friend who betrayed the other",
    second: fromAliceToBob("betrayed"),
  },
  {
    first: fromAliceToBob("sibling_of"),
    label: "siblings who are also spouses",
    second: fromAliceToBob("spouse_of"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent and child who are also spouses",
    second: fromAliceToBob("spouse_of"),
  },
  {
    first: fromAliceToBob("sibling_of"),
    label: "siblings with a mutual romantic interest",
    second: fromAliceToBob("mutual_romantic_interest"),
  },
  {
    first: fromAliceToBob("biological_parent_of"),
    label: "a biological parent who also adopts the child",
    second: fromAliceToBob("adoptive_parent_of"),
  },
  {
    first: fromAliceToBob("guardian_of"),
    label: "a guardian who is also a sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromAliceToBob("guardian_of"),
    label: "a guardian who is also the biological parent",
    second: fromAliceToBob("biological_parent_of"),
  },
  {
    first: fromAliceToBob("adoptive_parent_of"),
    label: "an adoptive parent of a sibling",
    second: fromAliceToBob("sibling_of"),
  },
  {
    first: fromAliceToBob("guardian_of"),
    label: "two characters who are each other's guardian",
    second: fromBobToAlice("guardian_of"),
  },
  {
    first: fromAliceToBob("guardian_of"),
    label: "a child who is the guardian of a parent",
    second: fromBobToAlice("biological_parent_of"),
  },
  {
    first: fromAliceToBob("spouse_of"),
    label: "spouses who are also former spouses",
    second: fromAliceToBob("ex_spouse_of"),
  },
  {
    first: fromAliceToBob("partner_of"),
    label: "partners who are also former partners",
    second: fromAliceToBob("ex_partner_of"),
  },
  {
    first: fromAliceToBob("engaged_to"),
    label: "an engaged couple who are also spouses",
    second: fromAliceToBob("spouse_of"),
  },
  {
    first: fromAliceToBob("unrequited_love_for"),
    label: "an unrequited love within a marriage",
    second: fromAliceToBob("spouse_of"),
  },
  {
    first: fromAliceToBob("mentor_of"),
    label: "two characters who mentor each other",
    second: fromBobToAlice("mentor_of"),
  },
  {
    first: fromAliceToBob("teacher_of"),
    label: "two characters who teach each other",
    second: fromBobToAlice("teacher_of"),
  },
  {
    first: fromAliceToBob("healer_of"),
    label: "two characters who heal each other",
    second: fromBobToAlice("healer_of"),
  },
  {
    first: fromAliceToBob("protector_of"),
    label: "two characters who protect each other",
    second: fromBobToAlice("protector_of"),
  },
  {
    first: fromAliceToBob("hunts"),
    label: "two characters who hunt each other",
    second: fromBobToAlice("hunts"),
  },
  {
    first: fromAliceToBob("summoner_of"),
    label: "two characters who summon each other",
    second: fromBobToAlice("summoner_of"),
  },
  {
    first: fromAliceToBob("commander_of"),
    label: "a commander who is the subordinate's employee",
    second: fromBobToAlice("employer_of"),
  },
];

describe("RELATIONSHIP_PAIR_RULES", () => {
  it("holds exactly the documented rules with their severities", () => {
    const severities = Object.fromEntries(
      Object.entries(RELATIONSHIP_PAIR_RULES).map(([id, rule]) => [id, rule.severity]),
    );

    expect(severities).toEqual({
      acquaintance_and_friend: "info",
      ancestor_and_full_sibling: "warning",
      best_friend_implies_friend: "info",
      biological_and_step_parent: "warning",
      biological_parent_full_sibling: "block",
      blood_and_step_sibling: "warning",
      full_and_half_sibling: "block",
      lineage_and_half_sibling: "warning",
      lineage_and_step_sibling: "warning",
      mutual_biological_parent: "block",
      mutual_command: "warning",
      mutual_interest_covers_one_sided: "info",
      mutual_parenthood: "warning",
      one_sided_interest_both_ways: "info",
      parent_implies_ancestor: "info",
      relative_is_less_specific: "info",
      spouse_covers_partner: "info",
      step_parent_and_sibling: "warning",
      supernatural_paradox: "warning",
      twin_and_half_sibling: "warning",
      twin_implies_sibling: "info",
      unrequited_but_returned: "warning",
    });
  });
});

describe("normalizeRelationshipPairEdge", () => {
  it.each<{ canonical: RelationshipType; inverse: RelationshipType }>([
    { canonical: "biological_parent_of", inverse: "biological_child_of" },
    { canonical: "adoptive_parent_of", inverse: "adoptive_child_of" },
    { canonical: "step_parent_of", inverse: "step_child_of" },
    { canonical: "guardian_of", inverse: "ward_of" },
    { canonical: "ancestor_of", inverse: "descendant_of" },
    { canonical: "commander_of", inverse: "serves_under" },
    { canonical: "leader_of", inverse: "subordinate_of" },
    { canonical: "employer_of", inverse: "employee_of" },
    { canonical: "master_of", inverse: "servant_of" },
    { canonical: "rules_over", inverse: "subject_of" },
    { canonical: "creator_of", inverse: "creation_of" },
    { canonical: "summoner_of", inverse: "summoned_by" },
    { canonical: "possesses", inverse: "possessed_by" },
    { canonical: "mentor_of", inverse: "pupil_of" },
    { canonical: "teacher_of", inverse: "student_of" },
    { canonical: "healer_of", inverse: "patient_of" },
    { canonical: "protector_of", inverse: "protected_by" },
    { canonical: "hunts", inverse: "hunted_by" },
    { canonical: "betrayed", inverse: "betrayed_by" },
  ])("turns $inverse into $canonical with the endpoints swapped", ({ canonical, inverse }) => {
    expect(normalizeRelationshipPairEdge(fromBobToAlice(inverse))).toEqual({
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: canonical,
    });
  });

  it.each<RelationshipType>(["biological_parent_of", "guardian_of", "hunts", "betrayed"])(
    "keeps the canonical side %s as it is",
    (type) => {
      expect(normalizeRelationshipPairEdge(fromAliceToBob(type))).toEqual({
        directionality: "directed",
        sourceCharacterId: ALICE,
        targetCharacterId: BOB,
        type,
      });
    },
  );

  it.each<RelationshipType>([
    "clone_of",
    "reincarnation_of",
    "romantic_interest_of",
    "unrequited_love_for",
    "trusted_by",
    "distrusts",
    "opposes",
  ])("keeps the directed type %s without an inverse as it is", (type) => {
    expect(normalizeRelationshipPairEdge(fromBobToAlice(type))).toEqual({
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type,
    });
  });

  it("marks a symmetric type as having no direction", () => {
    expect(normalizeRelationshipPairEdge(fromBobToAlice("half_sibling_of"))).toMatchObject({
      directionality: "symmetric",
      type: "half_sibling_of",
    });
  });

  it("leaves a custom relationship out of the rules", () => {
    expect(normalizeRelationshipPairEdge(fromAliceToBob("custom"))).toBeNull();
  });
});

describe("evaluateRelationshipPairRules normalization", () => {
  it.each<{
    canonical: RelationshipPairRuleEdge;
    existing: RelationshipPairRuleEdge;
    inverse: RelationshipPairRuleEdge;
    rule: RelationshipPairRuleId;
    severity: RelationshipRuleSeverity;
  }>([
    {
      canonical: fromAliceToBob("biological_parent_of"),
      existing: fromBobToAlice("biological_parent_of"),
      inverse: fromBobToAlice("biological_child_of"),
      rule: "mutual_biological_parent",
      severity: "block",
    },
    {
      canonical: fromAliceToBob("adoptive_parent_of"),
      existing: fromBobToAlice("adoptive_parent_of"),
      inverse: fromBobToAlice("adoptive_child_of"),
      rule: "mutual_parenthood",
      severity: "warning",
    },
    {
      canonical: fromAliceToBob("leader_of"),
      existing: fromBobToAlice("leader_of"),
      inverse: fromBobToAlice("subordinate_of"),
      rule: "mutual_command",
      severity: "warning",
    },
    {
      canonical: fromAliceToBob("possesses"),
      existing: fromBobToAlice("possesses"),
      inverse: fromBobToAlice("possessed_by"),
      rule: "supernatural_paradox",
      severity: "warning",
    },
    {
      canonical: fromAliceToBob("ancestor_of"),
      existing: fromAliceToBob("step_sibling_of"),
      inverse: fromBobToAlice("descendant_of"),
      rule: "lineage_and_step_sibling",
      severity: "warning",
    },
    {
      canonical: fromAliceToBob("biological_parent_of"),
      existing: fromBobToAlice("descendant_of"),
      inverse: fromBobToAlice("biological_child_of"),
      rule: "parent_implies_ancestor",
      severity: "info",
    },
  ])(
    "gives $rule for $inverse.type just as for $canonical.type",
    ({ canonical, existing, inverse, rule, severity }) => {
      const expected = [{ relationshipId: EXISTING_ID, rule, severity }];

      expect(evaluateAgainst({ candidate: canonical, existing })).toEqual(expected);
      expect(evaluateAgainst({ candidate: inverse, existing })).toEqual(expected);
    },
  );

  it.each<{ existing: RelationshipPairRuleEdge; label: string }>([
    { existing: fromAliceToBob("half_sibling_of"), label: "the same order" },
    { existing: fromBobToAlice("half_sibling_of"), label: "the reversed order" },
  ])("matches symmetric types stored in $label", ({ existing }) => {
    expect(evaluateAgainst({ candidate: fromAliceToBob("sibling_of"), existing })).toEqual([
      { relationshipId: EXISTING_ID, rule: "full_and_half_sibling", severity: "block" },
    ]);
  });
});

describe.each<{ cases: RuleCase[]; severity: RelationshipRuleSeverity }>([
  { cases: BLOCK_CASES, severity: "block" },
  { cases: WARNING_CASES, severity: "warning" },
  { cases: INFO_CASES, severity: "info" },
])("evaluateRelationshipPairRules $severity rules", ({ cases, severity }) => {
  it.each(cases)("finds $rule for $label", ({ first, rule, second }) => {
    expect(evaluateAgainst({ candidate: first, existing: second })).toEqual([
      { relationshipId: EXISTING_ID, rule, severity },
    ]);
  });

  it.each(cases)("finds $rule for $label with the sides swapped", ({ first, rule, second }) => {
    expect(evaluateAgainst({ candidate: second, existing: first })).toEqual([
      { relationshipId: EXISTING_ID, rule, severity },
    ]);
  });
});

describe("evaluateRelationshipPairRules boundaries", () => {
  it("keeps an unrequited love compatible with its object being the lover's romantic interest in either input order", () => {
    const love = fromAliceToBob("unrequited_love_for");
    const objectOfLove = fromBobToAlice("romantic_interest_of");

    expect(evaluateAgainst({ candidate: love, existing: objectOfLove })).toEqual([]);
    expect(evaluateAgainst({ candidate: objectOfLove, existing: love })).toEqual([]);
  });

  it("warns about an unrequited love and a mutual interest stored in either order", () => {
    const expected = [
      { relationshipId: EXISTING_ID, rule: "unrequited_but_returned", severity: "warning" },
    ];
    const candidate = fromAliceToBob("unrequited_love_for");

    expect(
      evaluateAgainst({ candidate, existing: fromAliceToBob("mutual_romantic_interest") }),
    ).toEqual(expected);
    expect(
      evaluateAgainst({ candidate, existing: fromBobToAlice("mutual_romantic_interest") }),
    ).toEqual(expected);
  });

  it.each<PairCase & { expected: Omit<RelationshipPairRuleFinding, "relationshipId">[] }>([
    {
      expected: [{ rule: "mutual_biological_parent", severity: "block" }],
      first: fromAliceToBob("biological_parent_of"),
      label: "mutual biological parents block instead of warning as mutual parenthood",
      second: fromBobToAlice("biological_parent_of"),
    },
    {
      expected: [{ rule: "mutual_parenthood", severity: "warning" }],
      first: fromAliceToBob("biological_parent_of"),
      label: "a biological and a step parent in opposite directions are mutual parenthood",
      second: fromBobToAlice("step_parent_of"),
    },
    {
      expected: [{ rule: "mutual_parenthood", severity: "warning" }],
      first: fromAliceToBob("biological_parent_of"),
      label: "a biological parent whose child is their ancestor is not a redundant ancestor",
      second: fromBobToAlice("ancestor_of"),
    },
    {
      expected: [],
      first: fromAliceToBob("adoptive_parent_of"),
      label: "an adoptive parent who is also a half sibling is not a lineage",
      second: fromAliceToBob("half_sibling_of"),
    },
    {
      expected: [{ rule: "lineage_and_half_sibling", severity: "warning" }],
      first: fromAliceToBob("ancestor_of"),
      label: "an ancestor who is a half sibling is not a full sibling case",
      second: fromAliceToBob("half_sibling_of"),
    },
    {
      expected: [],
      first: fromAliceToBob("adoptive_parent_of"),
      label: "an adoptive parent who is also a step sibling is not a lineage",
      second: fromAliceToBob("step_sibling_of"),
    },
    {
      expected: [],
      first: fromAliceToBob("step_sibling_of"),
      label: "step siblings who are also spouses share no blood",
      second: fromAliceToBob("spouse_of"),
    },
    {
      expected: [{ rule: "twin_implies_sibling", severity: "info" }],
      first: fromAliceToBob("twin_of"),
      label: "a twin who is a full sibling is only redundant",
      second: fromAliceToBob("sibling_of"),
    },
    {
      expected: [],
      first: fromAliceToBob("unrequited_love_for"),
      label: "an unrequited love repeated in the same direction",
      second: fromAliceToBob("unrequited_love_for"),
    },
    {
      expected: [],
      first: fromAliceToBob("commander_of"),
      label: "a commander who is led by the subordinate in another hierarchy",
      second: fromBobToAlice("leader_of"),
    },
    {
      expected: [],
      first: fromAliceToBob("clone_of"),
      label: "a clone of a reincarnation mixes two different paradox types",
      second: fromBobToAlice("reincarnation_of"),
    },
  ])("finds only the expected rules when $label", ({ expected, first, second }) => {
    expect(evaluateAgainst({ candidate: first, existing: second })).toEqual(
      expected.map((finding) => ({ ...finding, relationshipId: EXISTING_ID })),
    );
  });
});

describe("evaluateRelationshipPairRules relative_is_less_specific", () => {
  it.each(OTHER_FAMILY_TYPES)("hints that a relative is less specific than %s", (type) => {
    expect(
      evaluateAgainst({ candidate: fromAliceToBob("relative_of"), existing: fromAliceToBob(type) }),
    ).toEqual([
      { relationshipId: EXISTING_ID, rule: "relative_is_less_specific", severity: "info" },
    ]);
  });

  it.each(OTHER_FAMILY_TYPES)("hints the same when %s is the candidate", (type) => {
    expect(
      evaluateAgainst({ candidate: fromBobToAlice(type), existing: fromAliceToBob("relative_of") }),
    ).toEqual([
      { relationshipId: EXISTING_ID, rule: "relative_is_less_specific", severity: "info" },
    ]);
  });
});

describe("evaluateRelationshipPairRules compatible by design", () => {
  it.each(COMPATIBLE_CASES)("finds nothing for $label", ({ first, second }) => {
    expect(evaluateAgainst({ candidate: first, existing: second })).toEqual([]);
  });

  it.each(COMPATIBLE_CASES)(
    "finds nothing for $label with the sides swapped",
    ({ first, second }) => {
      expect(evaluateAgainst({ candidate: second, existing: first })).toEqual([]);
    },
  );

  it.each<RelationshipType>([
    "biological_parent_of",
    "sibling_of",
    "step_parent_of",
    "unrequited_love_for",
    "commander_of",
    "relative_of",
    "spouse_of",
    "custom",
  ])("finds nothing for a custom candidate against %s", (type) => {
    expect(
      evaluateAgainst({ candidate: fromAliceToBob("custom"), existing: fromBobToAlice(type) }),
    ).toEqual([]);
  });

  it.each<RelationshipType>([
    "biological_parent_of",
    "sibling_of",
    "step_parent_of",
    "unrequited_love_for",
    "commander_of",
    "relative_of",
    "spouse_of",
  ])("finds nothing for %s against a stored custom relationship", (type) => {
    expect(
      evaluateAgainst({ candidate: fromAliceToBob(type), existing: fromBobToAlice("custom") }),
    ).toEqual([]);
  });
});

describe("evaluateRelationshipPairRules with several relationships", () => {
  it("returns one finding per matching relationship, block first, then warning, then info", () => {
    const findings = evaluateRelationshipPairRules({
      candidate: fromAliceToBob("sibling_of"),
      existing: [
        { ...fromAliceToBob("relative_of"), id: "relative" },
        { ...fromBobToAlice("step_sibling_of"), id: "step-sibling" },
        { ...fromAliceToBob("friend_of"), id: "friend" },
        { ...fromAliceToBob("half_sibling_of"), id: "half-sibling" },
      ],
    });

    expect(findings).toEqual([
      { relationshipId: "half-sibling", rule: "full_and_half_sibling", severity: "block" },
      { relationshipId: "step-sibling", rule: "blood_and_step_sibling", severity: "warning" },
      { relationshipId: "relative", rule: "relative_is_less_specific", severity: "info" },
    ]);
  });

  it("ignores a relationship that connects a different pair", () => {
    const findings = evaluateRelationshipPairRules({
      candidate: fromAliceToBob("sibling_of"),
      existing: [
        {
          id: "alice-and-carol",
          sourceCharacterId: ALICE,
          targetCharacterId: CAROL,
          type: "half_sibling_of",
        },
        {
          id: "carol-and-bob",
          sourceCharacterId: CAROL,
          targetCharacterId: BOB,
          type: "half_sibling_of",
        },
      ],
    });

    expect(findings).toEqual([]);
  });
});
