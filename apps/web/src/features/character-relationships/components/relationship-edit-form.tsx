"use client";

import type { CharacterRelationshipDetailsView } from "@app/shared";

import { collapseSpaces } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipAuthoringSubject,
  RelationshipDraftState,
} from "../model/relationship-authoring";
import type { RelationshipEditSaveHold } from "../model/relationship-edit-save-hold";
import type {
  RelationshipFormInput,
  RelationshipFormValues,
} from "../model/relationship-form-schema";

import {
  defaultRelationshipBookId,
  toRelationshipEditBookStep,
} from "../model/relationship-book-step";
import { isRelationshipEditAdvancedField } from "../model/relationship-edit-advanced";
import { hasRelationshipEditGeneralChanges } from "../model/relationship-edit-changes";
import { toRelationshipEditParticipants } from "../model/relationship-edit-participants";
import { toRelationshipEditSaveHold } from "../model/relationship-edit-save-hold";
import { focusFirstRelationshipControl } from "../model/relationship-editor-focus";
import {
  relationshipEditDefaults,
  resolveRelationshipDirectionality,
  toRelationshipEdgeSignature,
} from "../model/relationship-form-input";
import { buildRelationshipFormSchema } from "../model/relationship-form-schema";
import { toRelationshipRuleVerdict } from "../model/relationship-rule-findings";
import { useRelationshipCreateTypeLabel } from "../model/use-relationship-create-type-label";
import { useRelationshipEditBookSections } from "../model/use-relationship-edit-book-sections";
import { useRelationshipEditBookState } from "../model/use-relationship-edit-book-state";
import { useRelationshipEditBookStep } from "../model/use-relationship-edit-book-step";
import { useRelationshipEditRuleCheck } from "../model/use-relationship-edit-rule-check";
import { useRelationshipEditSave } from "../model/use-relationship-edit-save";
import { useRelationshipEditType } from "../model/use-relationship-edit-type";
import { useRelationshipFormMessages } from "../model/use-relationship-form-messages";
import { useRelationshipRuleFindings } from "../model/use-relationship-rule-findings";
import { useRelationshipSaveErrorReporter } from "../model/use-relationship-save-error-reporter";
import { RelationshipBookChangeDialog } from "./relationship-book-change-dialog";
import { RelationshipBookField } from "./relationship-book-field";
import { RelationshipEditBookDetails } from "./relationship-edit-book-details";
import { RelationshipEditParticipants } from "./relationship-edit-participants";
import { RelationshipEditTypeSection } from "./relationship-edit-type-section";
import { RelationshipEditorBody, RelationshipEditorFooter } from "./relationship-editor-shell";
import { RelationshipFormRootError } from "./relationship-form-root-error";
import { RelationshipPartialSaveNotice } from "./relationship-partial-save-notice";
import { RelationshipRuleNotice } from "./relationship-rule-notice";
import { RelationshipRuleStatus } from "./relationship-rule-status";

const EDIT_HIDDEN_FIELDS: ReadonlySet<string> = new Set(["directionality", "source", "target"]);

type RelationshipEditFormProps = {
  onCancel: () => void;
  onDraftChange: (draft: RelationshipDraftState) => void;
  onSaved: () => void;
  presetBookId?: string;
  relationship: CharacterRelationshipDetailsView;
  subject: RelationshipAuthoringSubject;
};

export function RelationshipEditForm({
  onCancel,
  onDraftChange,
  onSaved,
  presetBookId,
  relationship,
  subject,
}: RelationshipEditFormProps) {
  const t = useTranslations("relationships.editor");
  const messages = useRelationshipFormMessages();
  const toTypeLabel = useRelationshipCreateTypeLabel();
  const bookStep = toRelationshipEditBookStep({ ...subject, relationship });
  const [original] = useState(relationship);
  const [desiredSourceId, setDesiredSourceId] = useState(original.sourceCharacterId);
  const [isAdvancedOpen, setAdvancedOpen] = useState(false);

  const form = useForm<RelationshipFormInput, unknown, RelationshipFormValues>({
    defaultValues: relationshipEditDefaults({
      bookId: defaultRelationshipBookId({
        presetBookId,
        relationship,
        scope: subject.scope,
        step: bookStep,
      }),
      relationship,
    }),
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(
        buildRelationshipFormSchema({
          messages,
          rules: { book: "optional", participants: "optional" },
        }),
      )(values, context, options),
  });
  const {
    control,
    formState: { dirtyFields, errors, isSubmitting },
    handleSubmit,
    register,
  } = form;
  const [category, type, customType, bookId] = useWatch({
    control,
    name: ["category", "type", "customType", "bookId"],
  });
  const edgeSignature = toRelationshipEdgeSignature({
    category,
    customType,
    sourceCharacterId: desiredSourceId,
    type,
  });
  const editBookStep = useRelationshipEditBookStep({ bookId, step: bookStep });
  const { statusRef: bookStatusRef, ...bookSections } = useRelationshipEditBookSections({ form });
  const editBook = useRelationshipEditBookState({
    form,
    onBaselineChange: bookSections.resetSections,
    relationship,
  });
  const isRoleChanged =
    desiredSourceId !== original.sourceCharacterId &&
    resolveRelationshipDirectionality({ directionality: original.directionality, type }) ===
      "directed";
  const hasDraftChanges =
    editBook.hasChanges || isRoleChanged || hasRelationshipEditGeneralChanges(dirtyFields);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    focusFirstRelationshipControl(formRef.current);
  }, []);

  useEffect(() => {
    onDraftChange({ isDirty: hasDraftChanges, isPending: isSubmitting });
  }, [hasDraftChanges, isSubmitting, onDraftChange]);

  const ruleFindings = useRelationshipRuleFindings(edgeSignature);
  const ruleReasonId = useId();
  const roleReasonId = useId();
  const reportSaveError = useRelationshipSaveErrorReporter({
    form,
    mode: "edit",
    onGone: onSaved,
    onRuleFindings: ruleFindings.report,
    revealField: (field) => {
      if (EDIT_HIDDEN_FIELDS.has(field)) return false;
      if (isRelationshipEditAdvancedField(field)) flushSync(() => setAdvancedOpen(true));
      bookSections.revealField(field);
      return true;
    },
  });
  const editSave = useRelationshipEditSave({
    onEdgeSaved: ruleFindings.clear,
    onSaved,
    relationship: editBook.relationshipAfterRemovals,
    reportSaveError,
  });
  const { roleGroupRef, ...editType } = useRelationshipEditType({
    form,
    participants: original,
    source: { onChange: setDesiredSourceId, value: desiredSourceId },
    stored: editSave.storedRelationship,
  });
  const ruleCheck = useRelationshipEditRuleCheck({
    original,
    sourceCharacterId: editType.sourceCharacterId,
    stored: editSave.storedRelationship,
    type: editType.isRolePending ? null : type,
  });
  const participants = toRelationshipEditParticipants({
    focusCharacter: subject.focusCharacter,
    pairItems: ruleCheck.items,
    relationship: original,
  });
  const ruleVerdict = toRelationshipRuleVerdict({
    check: ruleCheck.findings,
    server: ruleFindings.server,
  });
  const ruleConfirmation = ruleFindings.toConfirmation(ruleVerdict);
  const customName = type === "custom" ? collapseSpaces(customType) : "";
  const ruleCandidate =
    type === null ? null : toTypeLabel({ customName: customName === "" ? null : customName, type });
  const saveHold = toRelationshipEditSaveHold({
    confirmation: ruleConfirmation,
    isRoleMissing: editType.isRolePending,
    isRuleBlocked: ruleVerdict?.severity === "block",
    roleReasonId,
    ruleReasonId,
  });

  const submit = handleSubmit(
    (values) =>
      editSave.save(values, {
        confirmWarnings: ruleConfirmation?.isConfirmed === true,
        roles: {
          firstLabelCharacterId: original.sourceCharacterId,
          sourceCharacterId: editType.sourceCharacterId,
        },
      }),
    bookSections.openErrorSections,
  );

  function requestSave() {
    if (isSubmitting) return;
    if (!hasDraftChanges && !editSave.isPartiallySaved) return;
    if (saveHold !== null) {
      focusSaveHold(saveHold);
      return;
    }
    void submit();
  }

  function focusSaveHold({ kind }: RelationshipEditSaveHold) {
    switch (kind) {
      case "role":
        editType.revealRoleError();
        return;
      case "rule":
        ruleFindings.focus();
        return;
      case "unconfirmed":
        ruleFindings.focusConfirmation();
        return;
      default:
        assertNever(kind);
    }
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        requestSave();
      }}
      ref={formRef}
    >
      <RelationshipEditorBody>
        <RelationshipBookField
          control={control}
          error={errors.bookId}
          hint={bookId === null ? t("book.noneHint") : undefined}
          noBookLabel={t("book.noneEdit")}
          onBookChange={editBook.requestBookChange}
          step={editBookStep.step}
        />
        <RelationshipEditParticipants
          others={{ block: ruleCheck.others, onRetryFocusLost: () => form.setFocus("type") }}
          participants={participants}
        />
        <RelationshipEditTypeSection
          advanced={{ onOpenChange: setAdvancedOpen, open: isAdvancedOpen }}
          control={control}
          customDirectionality={editSave.storedRelationship.directionality}
          errors={errors}
          participants={participants}
          role={{
            ...editType.role,
            groupRef: roleGroupRef,
            onChange: editType.actions.changeRole,
          }}
          typeActions={{
            onCustomTypeStart: editType.actions.startCustomType,
            onStandardTypeChange: editType.actions.selectStandardType,
          }}
        />
        {ruleVerdict === null || ruleCandidate === null ? null : (
          <div className="flex min-w-0 flex-col gap-2">
            <RelationshipRuleNotice
              blockTitle={t("rules.block.saveTitle")}
              candidate={ruleCandidate}
              checkboxRef={ruleFindings.checkboxRef}
              confirmation={ruleConfirmation}
              headingRef={ruleFindings.headingRef}
              reasonId={ruleReasonId}
              related={{ firstId: original.sourceCharacterId, items: ruleCheck.items }}
              verdict={ruleVerdict}
            />
          </div>
        )}
        <RelationshipRuleStatus verdict={ruleCandidate === null ? null : ruleVerdict} />
        {bookId === null ? (
          <p className="text-xs text-muted-foreground">{t("spoilers.bookless")}</p>
        ) : (
          <RelationshipEditBookDetails
            book={{
              storedState: editBook.storedState,
              title: editBookStep.selectedTitle,
            }}
            control={control}
            errors={errors}
            isSubmitting={isSubmitting}
            onRemoved={editBook.markRemoved}
            register={register}
            relationshipId={relationship.id}
            sections={bookSections}
            statusRef={bookStatusRef}
          />
        )}
        <RelationshipFormRootError message={errors.root?.server?.message} />
      </RelationshipEditorBody>
      {editSave.isPartiallySaved ? (
        <div className="shrink-0 px-4 pb-3 sm:px-6">
          <RelationshipPartialSaveNotice isPending={isSubmitting} onRetry={() => requestSave()} />
        </div>
      ) : null}
      <RelationshipEditorFooter>
        <Button
          className="max-sm:min-h-11"
          disabled={isSubmitting}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {t("actions.cancel")}
        </Button>
        <Button
          aria-describedby={saveHold?.reasonId}
          aria-disabled={saveHold === null ? undefined : true}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:min-h-11"
          disabled={isSubmitting || !hasDraftChanges}
          loading={isSubmitting}
          type="submit"
        >
          {t("actions.saveChanges")}
        </Button>
        {saveHold?.kind === "role" ? (
          <span className="sr-only" id={roleReasonId}>
            {t("role.required")}
          </span>
        ) : null}
      </RelationshipEditorFooter>
      <RelationshipBookChangeDialog {...editBook.changeDialog} />
    </form>
  );
}
