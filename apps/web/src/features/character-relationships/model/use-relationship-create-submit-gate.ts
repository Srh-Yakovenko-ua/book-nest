"use client";

import type { Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useId, useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipFormInput, RelationshipFormValues } from "./relationship-form-schema";
import type { RelationshipRuleVerdict } from "./relationship-rule-findings";
import type { RelationshipCreateDuplicate } from "./use-relationship-create-existing";
import type { RelationshipRuleConfirmation } from "./use-relationship-rule-findings";

type CreateSubmitBlocker =
  | { checkboxId: string; kind: "unconfirmed" }
  | { kind: "duplicate" }
  | { kind: "incomplete" }
  | { kind: "rule" };

type UseRelationshipCreateSubmitGateArgs = {
  duplicate: Nullable<RelationshipCreateDuplicate>;
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  isIncomplete: boolean;
  isRoleMissing: boolean;
  rules: {
    confirmation: Nullable<RelationshipRuleConfirmation>;
    focus: () => void;
    focusConfirmation: () => void;
    verdict: Nullable<RelationshipRuleVerdict>;
  };
};

export function useRelationshipCreateSubmitGate({
  duplicate,
  form,
  isIncomplete,
  isRoleMissing,
  rules,
}: UseRelationshipCreateSubmitGateArgs) {
  const roleQuestionId = useId();
  const roleErrorId = useId();
  const duplicateMessageId = useId();
  const ruleReasonId = useId();
  const roleGroupRef = useRef<HTMLDivElement>(null);
  const duplicateNoticeRef = useRef<HTMLDivElement>(null);
  const [hasRoleAttempt, setHasRoleAttempt] = useState(false);
  const noticeDuplicate = form.formState.errors.type === undefined ? duplicate : null;
  const shownRoleErrorId = hasRoleAttempt && isRoleMissing ? roleErrorId : null;
  const ruleVerdict = duplicate === null ? rules.verdict : null;
  const ruleConfirmation = duplicate === null ? rules.confirmation : null;
  const blocker = toSubmitBlocker({
    confirmation: ruleConfirmation,
    isDuplicate: duplicate !== null,
    isIncomplete,
    isRuleBlocked: ruleVerdict?.severity === "block",
  });

  function focusDuplicate() {
    if (noticeDuplicate === null) form.setFocus("type");
    else duplicateNoticeRef.current?.focus();
  }

  function focusBlocker() {
    if (blocker === null) return;
    switch (blocker.kind) {
      case "duplicate":
        focusDuplicate();
        return;
      case "incomplete":
        return;
      case "rule":
        rules.focus();
        return;
      case "unconfirmed":
        rules.focusConfirmation();
        return;
      default:
        assertNever(blocker);
    }
  }

  function toReasonId(current: CreateSubmitBlocker): Nullable<string> {
    switch (current.kind) {
      case "duplicate":
        return noticeDuplicate === null ? null : duplicateMessageId;
      case "incomplete":
        return null;
      case "rule":
        return ruleReasonId;
      case "unconfirmed":
        return current.checkboxId;
      default:
        return assertNever(current);
    }
  }

  function revealRoleError() {
    setHasRoleAttempt(true);
    roleGroupRef.current?.focus();
  }

  return {
    clearRoleError: () => setHasRoleAttempt(false),
    confirmWarnings: ruleConfirmation?.isConfirmed === true,
    duplicateNotice: {
      duplicate: noticeDuplicate,
      messageId: duplicateMessageId,
      noticeRef: duplicateNoticeRef,
    },
    focusBlocker,
    holdsSubmit: blocker !== null && blocker.kind !== "incomplete",
    inactive: blocker === null ? null : { reasonId: toReasonId(blocker) },
    isRoleMissing,
    revealRoleError,
    role: { errorId: shownRoleErrorId, groupRef: roleGroupRef, questionId: roleQuestionId },
    ruleNotice:
      ruleVerdict === null
        ? null
        : { confirmation: ruleConfirmation, reasonId: ruleReasonId, verdict: ruleVerdict },
  };
}

function toSubmitBlocker({
  confirmation,
  isDuplicate,
  isIncomplete,
  isRuleBlocked,
}: {
  confirmation: Nullable<RelationshipRuleConfirmation>;
  isDuplicate: boolean;
  isIncomplete: boolean;
  isRuleBlocked: boolean;
}): Nullable<CreateSubmitBlocker> {
  if (isDuplicate) return { kind: "duplicate" };
  if (isRuleBlocked) return { kind: "rule" };
  if (isIncomplete) return { kind: "incomplete" };
  if (confirmation === null || confirmation.isConfirmed) return null;
  return { checkboxId: confirmation.checkboxId, kind: "unconfirmed" };
}
