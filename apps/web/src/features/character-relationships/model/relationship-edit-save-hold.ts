import type { Nullable } from "@app/shared";

import type { RelationshipRuleConfirmation } from "./use-relationship-rule-findings";

export type RelationshipEditSaveHold = {
  kind: "role" | "rule" | "unconfirmed";
  reasonId: string;
};

export function toRelationshipEditSaveHold({
  confirmation,
  isRoleMissing,
  isRuleBlocked,
  roleReasonId,
  ruleReasonId,
}: {
  confirmation: Nullable<RelationshipRuleConfirmation>;
  isRoleMissing: boolean;
  isRuleBlocked: boolean;
  roleReasonId: string;
  ruleReasonId: string;
}): Nullable<RelationshipEditSaveHold> {
  if (isRuleBlocked) return { kind: "rule", reasonId: ruleReasonId };
  if (isRoleMissing) return { kind: "role", reasonId: roleReasonId };
  if (confirmation === null || confirmation.isConfirmed) return null;
  return { kind: "unconfirmed", reasonId: confirmation.labelId };
}
