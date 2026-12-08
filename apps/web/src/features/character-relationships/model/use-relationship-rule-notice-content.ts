"use client";

import type { CharacterRelationshipListItemView } from "@app/shared";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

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

type FindingExisting =
  { kind: "cycle" } | { kind: "masked" } | { kind: "missing" } | { kind: "titled"; title: string };

export function useRelationshipRuleNoticeContent({
  candidate,
  related: { firstId, items },
}: {
  candidate: string;
  related: RelationshipRuleRelated;
}): (input: RelationshipRuleNoticeContentInput) => RelationshipRuleNoticeContent {
  const t = useTranslations("relationships.editor.rules.finding");
  const toPairLabel = useRelationshipPairLabel();

  function toFindingExisting(finding: RelationshipRuleFindingView): FindingExisting {
    if (finding.rule === "lineage_cycle") return { kind: "cycle" };
    if (finding.rule === null) return { kind: "masked" };
    const related = items.find(({ relationship }) => relationship.id === finding.relationshipId);
    if (related === undefined) return { kind: "missing" };
    const { relationship } = related;
    const isSourceFirst = relationship.source.id === firstId;
    const label = toPairLabel({
      edge: toRelationshipRoleEdge(relationship),
      first: isSourceFirst ? relationship.source : relationship.target,
      second: isSourceFirst ? relationship.target : relationship.source,
    });
    return label.tone === "masked" ? { kind: "masked" } : { kind: "titled", title: label.title };
  }

  function toReason(finding: RelationshipRuleFindingView): string {
    const existing = toFindingExisting(finding);
    switch (existing.kind) {
      case "cycle":
        return t("lineageCycle", { candidate });
      case "masked":
        return t("hidden", { severity: finding.severity });
      case "missing":
        return t("unnamed", { candidate, severity: finding.severity });
      case "titled":
        return t(finding.severity, { candidate, existing: existing.title });
      default:
        return assertNever(existing);
    }
  }

  function toExistingTitles(finding: RelationshipRuleFindingView): string[] {
    const existing = toFindingExisting(finding);
    return existing.kind === "titled" ? [existing.title] : [];
  }

  return ({ findings, severity }) => {
    const reasons = toDistinct(findings.map(toReason));
    if (severity !== "warning") return { kind: "reasons", reasons };
    const existing = toDistinct(findings.flatMap(toExistingTitles));
    if (existing.length === 0) return { kind: "reasons", reasons };
    const notes = toDistinct(
      findings.flatMap((finding) =>
        toFindingExisting(finding).kind === "titled" ? [] : toReason(finding),
      ),
    );
    return { candidate, existing, kind: "conflict", notes };
  };
}

function toDistinct(texts: readonly string[]): string[] {
  return [...new Set(texts)];
}
