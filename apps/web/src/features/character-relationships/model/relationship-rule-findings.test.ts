import type {
  CharacterRelationshipListItemView,
  RelationshipPairRuleEdge,
  RelationshipRuleSeverity,
  SafeRelationshipEdgeView,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CreateOrientation } from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";
import type { RelationshipRuleFindingView } from "./relationship-rule-findings";

import {
  toRelationshipCreateEdge,
  toRelationshipCreateRuleCandidate,
} from "./relationship-create-semantics";
import {
  findRelationshipPairRuleFindings,
  toRelationshipRuleConfirmationKey,
  toRelationshipRuleNoticeGroups,
  toRelationshipRuleVerdict,
} from "./relationship-rule-findings";
import {
  makeRelationshipEdge,
  makeRelationshipListItem,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";

type SeverityCase = {
  findings: readonly RelationshipRuleFindingView[];
  name: string;
  severity: RelationshipRuleSeverity;
};

const GERALT: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.geralt };
const CIRI: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.ciri };
const CANDIDATE = {
  ciriParentOfGeralt: {
    sourceCharacterId: CIRI.id,
    targetCharacterId: GERALT.id,
    type: "biological_parent_of",
  },
  geraltParentOfCiri: {
    sourceCharacterId: GERALT.id,
    targetCharacterId: CIRI.id,
    type: "biological_parent_of",
  },
} as const satisfies Record<string, RelationshipPairRuleEdge>;
const FINDING = {
  block: { relationshipId: "rel-parent", rule: "mutual_biological_parent", severity: "block" },
  cycle: { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
  info: { relationshipId: "rel-friend", rule: "best_friend_implies_friend", severity: "info" },
  warning: { relationshipId: "rel-ancestor", rule: "mutual_parenthood", severity: "warning" },
} as const satisfies Record<string, RelationshipRuleFindingView>;

const EDGE_IDENTITY = { edited: "edge-edited", other: "edge-other" } as const;

function pairItem(
  relationship: Partial<SafeRelationshipEdgeView>,
): CharacterRelationshipListItemView {
  return makeRelationshipListItem({ relationship: makeRelationshipEdge(relationship) });
}

function warningKey({
  findings,
  identity = EDGE_IDENTITY.edited,
}: {
  findings: readonly RelationshipRuleFindingView[];
  identity?: string;
}) {
  return toRelationshipRuleConfirmationKey({
    identity,
    verdict: { findings, origin: "check", severity: "warning" },
  });
}

describe("findRelationshipPairRuleFindings", () => {
  it("maps a relationship of the pair that breaks a rule to its finding", () => {
    expect(
      findRelationshipPairRuleFindings({
        candidate: CANDIDATE.ciriParentOfGeralt,
        excludedRelationshipId: null,
        items: [pairItem({ id: "rel-parent", type: "biological_parent_of" })],
      }),
    ).toEqual([FINDING.block]);
  });

  it.each<{ name: string; relationship: Partial<SafeRelationshipEdgeView> }>([
    { name: "a hidden type", relationship: { typeHidden: true } },
    { name: "no type", relationship: { type: null } },
  ])("skips a relationship with $name and still checks the visible ones", ({ relationship }) => {
    expect(
      findRelationshipPairRuleFindings({
        candidate: CANDIDATE.ciriParentOfGeralt,
        excludedRelationshipId: null,
        items: [
          pairItem({ id: "rel-hidden", type: "biological_parent_of", ...relationship }),
          pairItem({ id: "rel-ancestor", type: "ancestor_of" }),
        ],
      }),
    ).toEqual([FINDING.warning]);
  });

  it("leaves out only the relationship being edited", () => {
    expect(
      findRelationshipPairRuleFindings({
        candidate: CANDIDATE.geraltParentOfCiri,
        excludedRelationshipId: "rel-edited",
        items: [
          pairItem({ id: "rel-edited", type: "step_parent_of" }),
          pairItem({ id: "rel-ancestor", type: "ancestor_of" }),
        ],
      }),
    ).toEqual([
      { relationshipId: "rel-ancestor", rule: "parent_implies_ancestor", severity: "info" },
    ]);
  });

  it("finds nothing until the draft has a candidate", () => {
    expect(
      findRelationshipPairRuleFindings({
        candidate: null,
        excludedRelationshipId: null,
        items: [pairItem({ id: "rel-parent", type: "biological_parent_of" })],
      }),
    ).toEqual([]);
  });
});

describe("toRelationshipCreateRuleCandidate", () => {
  it.each<{ orientation: CreateOrientation; source: string; target: string }>([
    { orientation: "forward", source: GERALT.id, target: CIRI.id },
    { orientation: "reverse", source: CIRI.id, target: GERALT.id },
  ])(
    "checks a $orientation directed draft between its effective endpoints",
    ({ orientation, source, target }) => {
      const edge = toRelationshipCreateEdge({
        draft: {
          customType: "",
          directionality: "symmetric",
          source: GERALT,
          target: CIRI,
          type: "biological_parent_of",
        },
        orientation,
      });

      expect(toRelationshipCreateRuleCandidate(edge)).toEqual({
        sourceCharacterId: source,
        targetCharacterId: target,
        type: "biological_parent_of",
      });
    },
  );

  it("has no candidate while the draft has no type", () => {
    const edge = toRelationshipCreateEdge({
      draft: {
        customType: "",
        directionality: "symmetric",
        source: GERALT,
        target: CIRI,
        type: null,
      },
      orientation: "forward",
    });

    expect(toRelationshipCreateRuleCandidate(edge)).toBeNull();
  });
});

describe("toRelationshipRuleVerdict", () => {
  it("has no verdict when neither the pre-check nor the server found anything", () => {
    expect(toRelationshipRuleVerdict({ check: [], server: null })).toBeNull();
  });

  it("shows the pre-check findings until the server answers", () => {
    expect(
      toRelationshipRuleVerdict({ check: [FINDING.warning, FINDING.info], server: null }),
    ).toEqual({
      findings: [FINDING.warning, FINDING.info],
      origin: "check",
      severity: "warning",
    });
  });

  it("replaces the pre-check with the server findings once the server answers", () => {
    const verdict = toRelationshipRuleVerdict({ check: [FINDING.block], server: [FINDING.cycle] });

    expect(verdict).toEqual({ findings: [FINDING.cycle], origin: "server", severity: "warning" });
  });

  it.each<SeverityCase>([
    { findings: [FINDING.info], name: "info hints alone", severity: "info" },
    {
      findings: [FINDING.info, FINDING.warning],
      name: "a warning among hints",
      severity: "warning",
    },
    {
      findings: [FINDING.info, FINDING.warning, FINDING.block],
      name: "a block listed last",
      severity: "block",
    },
  ])("rates $name by the highest severity", ({ findings, severity }) => {
    expect(toRelationshipRuleVerdict({ check: findings, server: null })?.severity).toBe(severity);
  });
});

describe("toRelationshipRuleConfirmationKey", () => {
  it("has no key without a verdict", () => {
    expect(
      toRelationshipRuleConfirmationKey({ identity: EDGE_IDENTITY.edited, verdict: null }),
    ).toBeNull();
  });

  it("has no key for a block, even with warnings beside it", () => {
    expect(
      toRelationshipRuleConfirmationKey({
        identity: EDGE_IDENTITY.edited,
        verdict: { findings: [FINDING.warning, FINDING.block], origin: "check", severity: "block" },
      }),
    ).toBeNull();
  });

  it("has no key for hints alone", () => {
    expect(
      toRelationshipRuleConfirmationKey({
        identity: EDGE_IDENTITY.edited,
        verdict: { findings: [FINDING.info], origin: "check", severity: "info" },
      }),
    ).toBeNull();
  });

  it("gives the same warnings the same key in any order", () => {
    const key = warningKey({ findings: [FINDING.warning, FINDING.cycle] });

    expect(key).not.toBeNull();
    expect(warningKey({ findings: [FINDING.cycle, FINDING.warning] })).toBe(key);
  });

  it("leaves hints out of the key", () => {
    const key = warningKey({ findings: [FINDING.warning] });

    expect(key).not.toBeNull();
    expect(warningKey({ findings: [FINDING.info, FINDING.warning] })).toBe(key);
  });

  it("gives a different key to a different set of warnings", () => {
    const widerKey = warningKey({ findings: [FINDING.warning, FINDING.cycle] });

    expect(widerKey).not.toBe(warningKey({ findings: [FINDING.warning] }));
  });

  it("gives the same warnings a different key on another edge", () => {
    const otherEdgeKey = warningKey({ findings: [FINDING.warning], identity: EDGE_IDENTITY.other });

    expect(otherEdgeKey).not.toBe(warningKey({ findings: [FINDING.warning] }));
  });

  it.each<{ finding: RelationshipRuleFindingView; name: string }>([
    {
      finding: { relationshipId: FINDING.warning.relationshipId, rule: null, severity: "warning" },
      name: "a withheld rule on the same relationship",
    },
    {
      finding: {
        relationshipId: FINDING.warning.relationshipId,
        rule: "biological_and_step_parent",
        severity: "warning",
      },
      name: "another rule on the same relationship",
    },
    {
      finding: {
        relationshipId: "rel-step-parent",
        rule: FINDING.warning.rule,
        severity: "warning",
      },
      name: "the same rule on another relationship",
    },
  ])("tells a warning apart from $name", ({ finding }) => {
    const findingKey = warningKey({ findings: [finding] });

    expect(findingKey).not.toBe(warningKey({ findings: [FINDING.warning] }));
  });
});

describe("toRelationshipRuleNoticeGroups", () => {
  it("shows only the block group when a block sits among warnings and hints", () => {
    expect(
      toRelationshipRuleNoticeGroups({
        findings: [FINDING.info, FINDING.warning, FINDING.block, FINDING.cycle],
        origin: "check",
        severity: "block",
      }),
    ).toEqual([{ findings: [FINDING.block], severity: "block" }]);
  });

  it("puts the warning group before the hint group whatever order the findings arrive in", () => {
    expect(
      toRelationshipRuleNoticeGroups({
        findings: [FINDING.info, FINDING.warning, FINDING.cycle],
        origin: "server",
        severity: "warning",
      }),
    ).toEqual([
      { findings: [FINDING.warning, FINDING.cycle], severity: "warning" },
      { findings: [FINDING.info], severity: "info" },
    ]);
  });

  it("leaves out the hint group when there are no hints", () => {
    expect(
      toRelationshipRuleNoticeGroups({
        findings: [FINDING.warning],
        origin: "check",
        severity: "warning",
      }),
    ).toEqual([{ findings: [FINDING.warning], severity: "warning" }]);
  });

  it("shows only the hint group for hints alone", () => {
    expect(
      toRelationshipRuleNoticeGroups({
        findings: [FINDING.info],
        origin: "check",
        severity: "info",
      }),
    ).toEqual([{ findings: [FINDING.info], severity: "info" }]);
  });
});
