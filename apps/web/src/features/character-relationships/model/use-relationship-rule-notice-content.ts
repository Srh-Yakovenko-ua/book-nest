"use client";

import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RelationshipRuleFindingView } from "./relationship-rule-findings";

import { toRelationshipRoleEdge } from "./relationship-pair-presentation";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";

export type RelationshipRuleNoticeContent =
  | {
      candidate: string;
      existing: readonly string[];
      kind: "conflict";
      notes: readonly string[];
    }
  | { kind: "reasons"; reasons: readonly string[] };

export type RelationshipRuleNoticeContentInput = {
  findings: readonly RelationshipRuleFindingView[];
  severity: RelationshipRuleFindingView["severity"];
};

export type RelationshipRuleRelated = {
  firstId: string;
  items: readonly CharacterRelationshipListItemView[];
};

export function useRelationshipRuleNoticeContent({
  candidate,
  related: { firstId, items },
}: {
  candidate: string;
  related: RelationshipRuleRelated;
}): (input: RelationshipRuleNoticeContentInput) => RelationshipRuleNoticeContent {
  const t = useTranslations("relationships.editor.rules.finding");
  const toPairLabel = useRelationshipPairLabel();

  function toExistingTitle(finding: RelationshipRuleFindingView): Nullable<string> {
    if (finding.rule === null || finding.rule === "lineage_cycle") return null;
    const related = items.find(({ relationship }) => relationship.id === finding.relationshipId);
    if (related === undefined) return null;
    const { relationship } = related;
    const isSourceFirst = relationship.source.id === firstId;
    const label = toPairLabel({
      edge: toRelationshipRoleEdge(relationship),
      first: isSourceFirst ? relationship.source : relationship.target,
      second: isSourceFirst ? relationship.target : relationship.source,
    });
    return label.tone === "masked" ? null : label.title;
  }

  function toReason(finding: RelationshipRuleFindingView): string {
    if (finding.rule === "lineage_cycle") return t("lineageCycle", { candidate });
    const existing = toExistingTitle(finding);
    if (existing === null) return t("hidden", { severity: finding.severity });
    return t(finding.severity, { candidate, existing });
  }

  return ({ findings, severity }) => {
    const reasons = toDistinct(findings.map(toReason));
    if (severity !== "warning") return { kind: "reasons", reasons };
    const existing = toDistinct(findings.flatMap((finding) => toExistingTitle(finding) ?? []));
    if (existing.length === 0) return { kind: "reasons", reasons };
    const notes = toDistinct(
      findings.flatMap((finding) => (toExistingTitle(finding) === null ? toReason(finding) : [])),
    );
    return { candidate, existing, kind: "conflict", notes };
  };
}

function toDistinct(texts: readonly string[]): string[] {
  return [...new Set(texts)];
}
