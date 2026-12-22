"use client";

import type { CatalogRelationshipType, CharacterRelationshipDetailsView } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { getRelationshipTypeCategory } from "@app/shared";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useWatch } from "react-hook-form";

import type { CreateOrientation } from "./relationship-create-semantics";
import type { RelationshipEditEndpointIds, RelationshipEditRole } from "./relationship-edit-type";
import type { RelationshipFormInput, RelationshipFormValues } from "./relationship-form-schema";

import {
  toRelationshipEditCustomRole,
  toRelationshipEditOrientation,
  toRelationshipEditRoleChange,
  toRelationshipEditTypePick,
} from "./relationship-edit-type";
import { resolveRelationshipDirectionality } from "./relationship-form-input";

type UseRelationshipEditTypeArgs = {
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  participants: RelationshipEditEndpointIds;
  source: { onChange: (sourceCharacterId: string) => void; value: string };
  stored: Pick<CharacterRelationshipDetailsView, "directionality" | "sourceCharacterId" | "type">;
};

export function useRelationshipEditType({
  form,
  participants,
  source,
  stored,
}: UseRelationshipEditTypeArgs) {
  const { clearErrors, control, getValues, setFocus, setValue } = form;
  const [role, setRole] = useState<RelationshipEditRole>("answered");
  const [hasRoleAttempt, setHasRoleAttempt] = useState(false);
  const roleQuestionId = useId();
  const roleErrorId = useId();
  const roleGroupRef = useRef<HTMLDivElement>(null);
  const type = useWatch({ control, name: "type" });
  const isRolePending = role === "pending";
  const directionality = resolveRelationshipDirectionality({
    directionality: stored.directionality,
    type,
  });
  const sourceCharacterId = directionality === "directed" ? source.value : stored.sourceCharacterId;

  function settleRole(next: RelationshipEditRole) {
    setRole(next);
    setHasRoleAttempt(false);
  }

  function writeCatalogType(next: CatalogRelationshipType) {
    source.onChange(stored.sourceCharacterId);
    setValue("type", next, { shouldDirty: true });
    setValue("category", getRelationshipTypeCategory(next), { shouldDirty: true });
    clearErrors(["type", "category", "customType"]);
  }

  return {
    actions: {
      changeRole(orientation: CreateOrientation) {
        const change = toRelationshipEditRoleChange({
          orientation,
          participants,
          storedSourceId: stored.sourceCharacterId,
          type: getValues("type"),
        });
        settleRole("answered");
        if (change.kind === "type") {
          writeCatalogType(change.type);
          return;
        }
        source.onChange(change.sourceCharacterId);
        clearErrors("type");
      },
      selectStandardType(picked: CatalogRelationshipType) {
        const pick = toRelationshipEditTypePick({
          current: getValues("type"),
          picked,
          stored: stored.type,
        });
        if (pick.kind === "unchanged") return;
        settleRole(pick.role);
        writeCatalogType(pick.type);
      },
      startCustomType() {
        if (getValues("type") !== "custom") {
          flushSync(() => {
            settleRole(
              toRelationshipEditCustomRole({
                directionality: stored.directionality,
                storedType: stored.type,
              }),
            );
            source.onChange(stored.sourceCharacterId);
            setValue("type", "custom", { shouldDirty: true });
            setValue("category", "custom", { shouldDirty: true });
          });
          clearErrors(["type", "category"]);
        }
        setFocus("customType");
      },
    },
    isRolePending,
    revealRoleError() {
      setHasRoleAttempt(true);
      roleGroupRef.current?.focus();
    },
    role: {
      errorId: hasRoleAttempt && isRolePending ? roleErrorId : null,
      questionId: roleQuestionId,
      value: isRolePending
        ? null
        : toRelationshipEditOrientation({ participants, sourceCharacterId, type }),
    },
    roleGroupRef,
    sourceCharacterId,
  };
}
