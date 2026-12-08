import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { RelationshipEditSaveHold } from "./relationship-edit-save-hold";
import type { RelationshipRuleConfirmation } from "./use-relationship-rule-findings";

import { toRelationshipEditSaveHold } from "./relationship-edit-save-hold";

type SaveHoldCase = {
  confirmation: Nullable<RelationshipRuleConfirmation>;
  hold: RelationshipEditSaveHold;
  isRoleMissing: boolean;
  isRuleBlocked: boolean;
  name: string;
};

const REASON_ID = {
  confirmLabel: "rule-confirm-label",
  role: "role-question-error",
  rule: "rule-block-notice",
} as const;

function ruleConfirmation(isConfirmed: boolean): RelationshipRuleConfirmation {
  return {
    checkboxId: "rule-confirm",
    isConfirmed,
    labelId: REASON_ID.confirmLabel,
    onConfirmedChange: () => undefined,
  };
}

function saveHold({
  confirmation,
  isRoleMissing,
  isRuleBlocked,
}: Omit<SaveHoldCase, "hold" | "name">): Nullable<RelationshipEditSaveHold> {
  return toRelationshipEditSaveHold({
    confirmation,
    isRoleMissing,
    isRuleBlocked,
    roleReasonId: REASON_ID.role,
    ruleReasonId: REASON_ID.rule,
  });
}

describe("toRelationshipEditSaveHold", () => {
  it.each<SaveHoldCase>([
    {
      confirmation: ruleConfirmation(false),
      hold: { kind: "rule", reasonId: REASON_ID.rule },
      isRoleMissing: true,
      isRuleBlocked: true,
      name: "a blocking pair rule ahead of a missing role and an unconfirmed warning",
    },
    {
      confirmation: ruleConfirmation(false),
      hold: { kind: "role", reasonId: REASON_ID.role },
      isRoleMissing: true,
      isRuleBlocked: false,
      name: "a missing role ahead of an unconfirmed warning",
    },
    {
      confirmation: ruleConfirmation(false),
      hold: { kind: "unconfirmed", reasonId: REASON_ID.confirmLabel },
      isRoleMissing: false,
      isRuleBlocked: false,
      name: "an unconfirmed warning",
    },
  ])("R10 holds the save for $name", ({ confirmation, hold, isRoleMissing, isRuleBlocked }) => {
    expect(saveHold({ confirmation, isRoleMissing, isRuleBlocked })).toEqual(hold);
  });

  it.each<{ confirmation: Nullable<RelationshipRuleConfirmation>; name: string }>([
    { confirmation: ruleConfirmation(true), name: "a confirmed warning" },
    { confirmation: null, name: "no warning" },
  ])("R10 lets the save through with $name", ({ confirmation }) => {
    expect(saveHold({ confirmation, isRoleMissing: false, isRuleBlocked: false })).toBeNull();
  });
});
