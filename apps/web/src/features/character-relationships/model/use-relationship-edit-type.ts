"use client";

import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { getRelationshipTypeCategory } from "@app/shared";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useWatch } from "react-hook-form";

import type { CreateOrientation } from "./relationship-create-semantics";
import type { RelationshipEditRole } from "./relationship-edit-type";
import type { RelationshipFormInput, RelationshipFormValues } from "./relationship-form-schema";

import {
  toRelationshipEditOrientation,
  toRelationshipEditOrientations,
  toRelationshipEditPairType,
  toRelationshipEditTypePick,
} from "./relationship-edit-type";

type UseRelationshipEditTypeArgs = {
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  storedType: Nullable<RelationshipType>;
};

export function useRelationshipEditType({ form, storedType }: UseRelationshipEditTypeArgs) {
  const { clearErrors, control, getValues, setFocus, setValue } = form;
  const [role, setRole] = useState<RelationshipEditRole>("answered");
  const [hasRoleAttempt, setHasRoleAttempt] = useState(false);
  const roleQuestionId = useId();
  const roleErrorId = useId();
  const roleGroupRef = useRef<HTMLDivElement>(null);
  const type = useWatch({ control, name: "type" });
  const isRolePending = role === "pending";

  function settleRole(next: RelationshipEditRole) {
    setRole(next);
    setHasRoleAttempt(false);
  }

  function writeCatalogType(next: CatalogRelationshipType) {
    setValue("type", next, { shouldDirty: true });
    setValue("category", getRelationshipTypeCategory(next), { shouldDirty: true });
    clearErrors(["type", "category", "customType"]);
  }

  return {
    actions: {
      changeRole(orientation: CreateOrientation) {
        const current = getValues("type");
        const next = toRelationshipEditPairType({ orientation, type: current });
        if (next === null) return;
        settleRole("answered");
        if (next !== current) writeCatalogType(next);
      },
      selectStandardType(picked: CatalogRelationshipType) {
        const pick = toRelationshipEditTypePick({
          current: getValues("type"),
          picked,
          stored: storedType,
        });
        if (pick.kind === "unchanged") return;
        settleRole(pick.role);
        writeCatalogType(pick.type);
      },
      startCustomType() {
        settleRole("answered");
        if (getValues("type") !== "custom") {
          flushSync(() => {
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
      orientations: toRelationshipEditOrientations(type),
      questionId: roleQuestionId,
      value: isRolePending ? null : toRelationshipEditOrientation(type),
    },
    roleGroupRef,
  };
}
