"use client";

import type { Nullable, RelationshipDirectionality, RelationshipRuleFinding } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipBookDetailsSection,
  RelationshipBookDetailsSections,
} from "./relationship-book-details-sections";
import type { CreateOrientation } from "./relationship-create-semantics";
import type {
  RelationshipCreateBookContextKind,
  RelationshipCreateFocusTarget,
} from "./relationship-create-step";
import type {
  RelationshipFormField,
  RelationshipFormInput,
  RelationshipFormValues,
} from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

import { BOOK_DETAILS } from "./relationship-book-details-sections";
import { toVisibleCreateParticipantField } from "./relationship-create-semantics";
import {
  isCreatePairError,
  planCreateErrorReveal,
  toCreateErrorFields,
} from "./relationship-create-step";
import { focusFirstRelationshipControl } from "./relationship-editor-focus";
import { toRelationshipSaveError } from "./relationship-save-error";

const CREATE_FLOW = {
  duplicateReason: "duplicate",
  errors: { pair: "root.pair", root: "root.server" },
  firstEndedField: "bookState.endedChapter",
  initialSections: BOOK_DETAILS.closedSections,
} as const satisfies {
  duplicateReason: RelationshipFieldErrorReason;
  errors: Record<string, `root.${string}`>;
  firstEndedField: RelationshipFormField;
  initialSections: RelationshipBookDetailsSections;
};

type UseRelationshipCreateFlowArgs = {
  bookContextKind: RelationshipCreateBookContextKind;
  directionality: RelationshipDirectionality;
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  onRuleFindings: (findings: readonly RelationshipRuleFinding[]) => void;
  orientation: CreateOrientation;
};

export function useRelationshipCreateFlow({
  bookContextKind,
  directionality,
  form,
  onRuleFindings,
  orientation,
}: UseRelationshipCreateFlowArgs) {
  const t = useTranslations("relationships.editor.errors");
  const tToast = useTranslations("relationships.toast");
  const [sections, setSections] = useState<RelationshipBookDetailsSections>(
    CREATE_FLOW.initialSections,
  );
  const [, setFocusRevision] = useState(0);
  const pendingFocus = useRef<Nullable<RelationshipCreateFocusTarget>>(null);
  const pairErrorRef = useRef<HTMLParagraphElement>(null);
  const rootErrorRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    switch (target.kind) {
      case "field":
        form.setFocus(target.field);
        return;
      case "pair":
        pairErrorRef.current?.focus();
        return;
      case "root":
        rootErrorRef.current?.focus();
        return;
      case "status":
        focusFirstRelationshipControl(statusRef.current);
        return;
      default:
        assertNever(target);
    }
  });

  function requestFocus(target: RelationshipCreateFocusTarget) {
    pendingFocus.current = target;
    setFocusRevision((revision) => revision + 1);
  }

  function openSections(toOpen: readonly RelationshipBookDetailsSection[]) {
    if (toOpen.length === 0) return;
    setSections((current) => {
      const next = { ...current };
      for (const section of toOpen) next[section] = true;
      return next;
    });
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

  function openErrorSections() {
    const reveal = planCreateErrorReveal({ bookContextKind, fields: collectErrorFields() });
    if (reveal !== null) openSections(reveal.sections);
  }

  function reportFieldError({
    field,
    reason,
  }: {
    field: RelationshipFormField;
    reason: RelationshipFieldErrorReason;
  }) {
    const message = reason === CREATE_FLOW.duplicateReason ? t("duplicateCreate") : t(reason);
    if (isCreatePairError({ bookContextKind, field, reason })) {
      form.setError(CREATE_FLOW.errors.pair, { message });
      requestFocus({ kind: "pair" });
      return;
    }
    const visibleField = toVisibleCreateParticipantField({ directionality, field, orientation });
    form.setError(visibleField, { message, type: reason });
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
      case "field":
        reportFieldError(saveError);
        return;
      case "gone":
      case "unknown":
        if (classifyMutationError(error).kind === "unknown") {
          toast.warning(tToast("saveUnconfirmed"));
          return;
        }
        toast.error(tToast("createError"));
        return;
      case "invalid":
        reportInvalidFields(saveError.fields);
        return;
      case "rules":
        onRuleFindings(saveError.findings);
        return;
      default:
        assertNever(saveError);
    }
  }

  return {
    addEndings: () => {
      openSections(["endings"]);
      requestFocus({ field: CREATE_FLOW.firstEndedField, kind: "field" });
    },
    clearPairError: () => form.clearErrors(CREATE_FLOW.errors.pair),
    hasDuplicateError: () => form.getFieldState("type").error?.type === CREATE_FLOW.duplicateReason,
    openEndings: () => openSections(["positions", "endings"]),
    openErrorSections,
    pairErrorRef,
    rejectSubmit: () => revealErrors(collectErrorFields()),
    reportSaveError,
    resetSections: () => setSections(CREATE_FLOW.initialSections),
    rootErrorRef,
    sections,
    setSectionOpen: (section: RelationshipBookDetailsSection, open: boolean) =>
      setSections((current) => ({ ...current, [section]: open })),
    statusRef,
  };
}
