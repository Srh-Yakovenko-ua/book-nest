"use client";

import type { Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useId, useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipFormInput, RelationshipFormValues } from "./relationship-form-schema";
import type { RelationshipCreateDuplicate } from "./use-relationship-create-existing";

type CreateSubmitBlock = "duplicate" | "role";

type UseRelationshipCreateSubmitGateArgs = {
  duplicate: Nullable<RelationshipCreateDuplicate>;
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  isRoleMissing: boolean;
};

export function useRelationshipCreateSubmitGate({
  duplicate,
  form,
  isRoleMissing,
}: UseRelationshipCreateSubmitGateArgs) {
  const roleQuestionId = useId();
  const roleErrorId = useId();
  const duplicateMessageId = useId();
  const roleGroupRef = useRef<HTMLDivElement>(null);
  const duplicateNoticeRef = useRef<HTMLDivElement>(null);
  const [hasRoleAttempt, setHasRoleAttempt] = useState(false);
  const noticeDuplicate = form.formState.errors.type === undefined ? duplicate : null;
  const block = toCreateSubmitBlock({ hasDuplicate: duplicate !== null, isRoleMissing });
  const shownRoleErrorId = hasRoleAttempt && block === "role" ? roleErrorId : null;

  function reasonId(current: CreateSubmitBlock): Nullable<string> {
    switch (current) {
      case "duplicate":
        return noticeDuplicate === null ? null : duplicateMessageId;
      case "role":
        return shownRoleErrorId ?? roleQuestionId;
      default:
        return assertNever(current);
    }
  }

  function focusReason() {
    switch (block) {
      case "duplicate":
        if (noticeDuplicate === null) form.setFocus("type");
        else duplicateNoticeRef.current?.focus();
        return;
      case null:
        return;
      case "role":
        setHasRoleAttempt(true);
        roleGroupRef.current?.focus();
        return;
      default:
        assertNever(block);
    }
  }

  return {
    clearRoleError: () => setHasRoleAttempt(false),
    duplicateNotice: {
      duplicate: noticeDuplicate,
      messageId: duplicateMessageId,
      noticeRef: duplicateNoticeRef,
    },
    focusReason,
    inactive: block === null ? null : { reasonId: reasonId(block) },
    isBlocked: block !== null,
    role: { errorId: shownRoleErrorId, groupRef: roleGroupRef, questionId: roleQuestionId },
  };
}

function toCreateSubmitBlock({
  hasDuplicate,
  isRoleMissing,
}: {
  hasDuplicate: boolean;
  isRoleMissing: boolean;
}): Nullable<CreateSubmitBlock> {
  if (isRoleMissing) return "role";
  return hasDuplicate ? "duplicate" : null;
}
