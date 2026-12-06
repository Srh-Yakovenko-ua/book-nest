"use client";

import type { Nullable, RelationshipDirectionality } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { assertNever } from "@/lib/assert-never";

import type { CreateOrientation } from "./relationship-create-semantics";
import type {
  RelationshipCreateBookContextKind,
  RelationshipCreateFocusTarget,
  RelationshipCreateSection,
  RelationshipCreateSections,
} from "./relationship-create-step";
import type {
  RelationshipFormField,
  RelationshipFormInput,
  RelationshipFormValues,
} from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

import { toVisibleCreateParticipantField } from "./relationship-create-semantics";
import {
  isCreatePairError,
  planCreateErrorReveal,
  toCreateErrorFields,
} from "./relationship-create-step";
import { focusFirstRelationshipControl } from "./relationship-editor-focus";
import { toRelationshipSaveError } from "./relationship-save-error";

const CREATE_FLOW = {
  closedSections: { details: false, positions: false, spoilers: false },
  errors: { pair: "root.pair", root: "root.server" },
} as const satisfies {
  closedSections: RelationshipCreateSections;
  errors: Record<string, `root.${string}`>;
};

type UseRelationshipCreateFlowArgs = {
  bookContextKind: RelationshipCreateBookContextKind;
  directionality: RelationshipDirectionality;
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  onFamilyCycle: (overridable: boolean) => void;
  orientation: CreateOrientation;
};

export function useRelationshipCreateFlow({
  bookContextKind,
  directionality,
  form,
  onFamilyCycle,
  orientation,
}: UseRelationshipCreateFlowArgs) {
  const t = useTranslations("relationships.editor.errors");
  const tToast = useTranslations("relationships.toast");
  const [sections, setSections] = useState<RelationshipCreateSections>(CREATE_FLOW.closedSections);
  const [, setFocusRevision] = useState(0);
  const pendingFocus = useRef<Nullable<RelationshipCreateFocusTarget>>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const pairErrorRef = useRef<HTMLParagraphElement>(null);
  const rootErrorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    switch (target.kind) {
      case "details":
        focusFirstRelationshipControl(detailsRef.current);
        return;
      case "field":
        form.setFocus(target.field);
        return;
      case "pair":
        pairErrorRef.current?.focus();
        return;
      case "root":
        rootErrorRef.current?.focus();
        return;
      default:
        assertNever(target);
    }
  });

  function requestFocus(target: RelationshipCreateFocusTarget) {
    pendingFocus.current = target;
    setFocusRevision((revision) => revision + 1);
  }

  function openSections(toOpen: readonly RelationshipCreateSection[]) {
    if (toOpen.length === 0) return;
    setSections((current) => ({
      details: current.details || toOpen.includes("details"),
      positions: current.positions || toOpen.includes("positions"),
      spoilers: current.spoilers || toOpen.includes("spoilers"),
    }));
  }

  function revealErrors(fields: readonly RelationshipFormField[]) {
    const reveal = planCreateErrorReveal({ bookContextKind, fields });
    if (reveal === null) {
      requestFocus({ kind: "root" });
      return;
    }
    openSections(reveal.sections);
    requestFocus(reveal.focus);
  }

  function collectErrorFields(): RelationshipFormField[] {
    return toCreateErrorFields((field) => form.getFieldState(field).error !== undefined);
  }

  function reportFieldError({
    field,
    reason,
  }: {
    field: RelationshipFormField;
    reason: RelationshipFieldErrorReason;
  }) {
    const message = reason === "duplicate" ? t("duplicateCreate") : t(reason);
    if (isCreatePairError({ bookContextKind, field, reason })) {
      form.setError(CREATE_FLOW.errors.pair, { message });
      requestFocus({ kind: "pair" });
      return;
    }
    const visibleField = toVisibleCreateParticipantField({ directionality, field, orientation });
    form.setError(visibleField, { message });
    revealErrors([visibleField]);
  }

  function reportInvalidFields(serverFields: readonly RelationshipFormField[]) {
    const fields = serverFields.map((field) =>
      toVisibleCreateParticipantField({ directionality, field, orientation }),
    );
    for (const field of fields) form.setError(field, { message: t("invalidValue") });
    form.setError(CREATE_FLOW.errors.root, { message: t("validation") });
    revealErrors(fields);
  }

  function reportSaveError(error: unknown) {
    const saveError = toRelationshipSaveError(error);
    switch (saveError.kind) {
      case "familyCycle":
        onFamilyCycle(saveError.overridable);
        return;
      case "field":
        reportFieldError(saveError);
        return;
      case "gone":
      case "unknown":
        toast.error(tToast("createError"));
        return;
      case "invalid":
        reportInvalidFields(saveError.fields);
        return;
      default:
        assertNever(saveError);
    }
  }

  return {
    clearPairError: () => form.clearErrors(CREATE_FLOW.errors.pair),
    detailsRef,
    openPositions: () => openSections(["positions"]),
    pairErrorRef,
    rejectSubmit: () => revealErrors(collectErrorFields()),
    reportSaveError,
    resetSections: () => setSections(CREATE_FLOW.closedSections),
    rootErrorRef,
    sections,
    setSectionOpen: (section: RelationshipCreateSection, open: boolean) =>
      setSections((current) => ({ ...current, [section]: open })),
  };
}
