import type {
  CharacterRelationshipListItemView,
  Nullable,
  RelationshipPairRuleEdge,
  RelationshipPairRuleExistingEdge,
  RelationshipRuleId,
  RelationshipRuleSeverity,
} from "@app/shared";

import { evaluateRelationshipPairRules, RelationshipRuleSeveritySchema } from "@app/shared";

export type RelationshipRuleFindingView = {
  relationshipId: Nullable<string>;
  rule: Nullable<RelationshipRuleId>;
  severity: RelationshipRuleSeverity;
};

export type RelationshipRuleVerdict = {
  findings: readonly RelationshipRuleFindingView[];
  origin: RelationshipRuleVerdictOrigin;
  severity: RelationshipRuleSeverity;
};

export type RelationshipRuleVerdictOrigin = "check" | "server";

type RelationshipRuleNoticeGroup = {
  findings: readonly RelationshipRuleFindingView[];
  severity: RelationshipRuleSeverity;
};

export function findRelationshipPairRuleFindings({
  candidate,
  excludedRelationshipId,
  items,
}: {
  candidate: Nullable<RelationshipPairRuleEdge>;
  excludedRelationshipId: Nullable<string>;
  items: readonly CharacterRelationshipListItemView[];
}): RelationshipRuleFindingView[] {
  if (candidate === null) return [];
  const existing = items.flatMap(({ relationship }): RelationshipPairRuleExistingEdge[] => {
    if (relationship.typeHidden || relationship.type === null) return [];
    if (relationship.id === excludedRelationshipId) return [];
    return [
      {
        id: relationship.id,
        sourceCharacterId: relationship.source.id,
        targetCharacterId: relationship.target.id,
        type: relationship.type,
      },
    ];
  });
  return evaluateRelationshipPairRules({ candidate, existing });
}

export function isRelationshipRuleAlert({
  origin,
  severity,
}: {
  origin: RelationshipRuleVerdictOrigin;
  severity: RelationshipRuleSeverity;
}): boolean {
  return severity === "block" || origin === "server";
}

export function toRelationshipRuleConfirmationKey({
  identity,
  verdict,
}: {
  identity: string;
  verdict: Nullable<RelationshipRuleVerdict>;
}): Nullable<string> {
  if (verdict === null || verdict.severity === "block") return null;
  const warningKeys = verdict.findings
    .filter((finding) => finding.severity === "warning")
    .map((finding) => toFindingKey(finding))
    .sort((left, right) => left.localeCompare(right));
  return warningKeys.length === 0 ? null : JSON.stringify([identity, ...warningKeys]);
}

export function toRelationshipRuleNoticeGroups(
  verdict: RelationshipRuleVerdict,
): RelationshipRuleNoticeGroup[] {
  const shown: readonly RelationshipRuleSeverity[] =
    verdict.severity === "block" ? ["block"] : ["warning", "info"];
  return shown.flatMap((severity) => {
    const findings = verdict.findings.filter((finding) => finding.severity === severity);
    return findings.length === 0 ? [] : [{ findings, severity }];
  });
}

export function toRelationshipRuleVerdict({
  check,
  server,
}: {
  check: readonly RelationshipRuleFindingView[];
  server: Nullable<readonly RelationshipRuleFindingView[]>;
}): Nullable<RelationshipRuleVerdict> {
  const findings = server ?? check;
  const severity = RelationshipRuleSeveritySchema.options.find((option) =>
    findings.some((finding) => finding.severity === option),
  );
  if (severity === undefined) return null;
  return { findings, origin: server === null ? "check" : "server", severity };
}

function toFindingKey({ relationshipId, rule }: RelationshipRuleFindingView): string {
  return `${relationshipId ?? "none"}:${rule ?? "hidden"}`;
}
