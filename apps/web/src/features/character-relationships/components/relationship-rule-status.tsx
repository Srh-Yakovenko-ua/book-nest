"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RelationshipRuleVerdict } from "../model/relationship-rule-findings";

import {
  isRelationshipRuleAlert,
  toRelationshipRuleNoticeGroups,
} from "../model/relationship-rule-findings";

export function RelationshipRuleStatus({
  verdict,
}: {
  verdict: Nullable<RelationshipRuleVerdict>;
}) {
  const t = useTranslations("relationships.editor.rules");
  const titles =
    verdict === null
      ? []
      : toRelationshipRuleNoticeGroups(verdict).flatMap(({ severity }) =>
          isRelationshipRuleAlert({ origin: verdict.origin, severity })
            ? []
            : t(`${severity}.title`),
        );

  return (
    <div className="sr-only" role="status">
      {titles.map((title) => (
        <p key={title}>{title}</p>
      ))}
    </div>
  );
}
