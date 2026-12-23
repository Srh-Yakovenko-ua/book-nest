"use client";

import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";

import { collapseSpaces } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogForm } from "@/components/form-dialog-frame";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { assertNever } from "@/lib/assert-never";

import type { RelationshipAuthoringSubject } from "../model/relationship-authoring";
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
  hasRelationshipEdgeChanges,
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
import { RelationshipEditorAction, RelationshipEditorFooter } from "./relationship-editor-shell";
import { RelationshipFormRootError } from "./relationship-form-root-error";
import { RelationshipPartialSaveNotice } from "./relationship-partial-save-notice";
import { RelationshipRuleNotice } from "./relationship-rule-notice";
import { RelationshipRuleStatus } from "./relationship-rule-status";

const EDIT_HIDDEN_FIELDS: ReadonlySet<string> = new Set(["directionality", "source", "target"]);

type RelationshipEditFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  onSaved: () => void;
  presetBookId?: string;
  refetchError: Nullable<RefetchErrorState>;
  relationship: CharacterRelationshipDetailsView;
  subject: RelationshipAuthoringSubject;
};

export function RelationshipEditForm({
  onCancel,
  onDraftChange,
  onSaved,
  presetBookId,
  refetchError,
  relationship,
  subject,
}: RelationshipEditFormProps) {
  const t = useTranslations("relationships.editor");
  const tForm = useTranslations("common.form");
  const messages = useRelationshipFormMessages();
  const toTypeLabel = useRelationshipCreateTypeLabel();
  const bookStep = toRelationshipEditBookStep({ ...subject, relationship });
  const [original] = useState(relationship);
  const [desiredSourceId, setDesiredSourceId] = useState(original.sourceCharacterId);
  const [isAdvancedOpen, setAdvancedOpen] = useState(false);
  const [hasLaterInput, setLaterInput] = useState(false);
  const [confirmed, setConfirmed] = useState<Nullable<CharacterRelationshipDetailsView>>(null);
  const outcome = useSubmissionOutcome();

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
  const [category, type, customType, bookId, isCanonical, sourceLabel, targetLabel] = useWatch({
    control,
    name: ["category", "type", "customType", "bookId", "isCanonical", "sourceLabel", "targetLabel"],
  });
  const edgeSignature = toRelationshipEdgeSignature({
    category,
    customType,
    sourceCharacterId: desiredSourceId,
    type,
  });
  const editBookStep = useRelationshipEditBookStep({ bookId, step: bookStep });
  const { statusRef: bookStatusRef, ...bookSections } = useRelationshipEditBookSections({
    form,
    isBusy: outcome.isBusy,
  });
  const editBook = useRelationshipEditBookState({
    form,
    onBaselineChange: bookSections.resetSections,
    relationship: confirmed ?? original,
  });
  const isRoleChanged =
    desiredSourceId !== original.sourceCharacterId &&
    resolveRelationshipDirectionality({ directionality: original.directionality, type }) ===
      "directed";
  const hasDraftChanges =
    editBook.hasChanges ||
    (confirmed === null
      ? isRoleChanged || hasRelationshipEditGeneralChanges(dirtyFields)
      : hasRelationshipEdgeChanges({
          relationship: confirmed,
          roles: {
            firstLabelCharacterId: original.sourceCharacterId,
            sourceCharacterId: desiredSourceId,
          },
          values: { category, customType, isCanonical, sourceLabel, targetLabel, type },
        }));
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    focusFirstRelationshipControl(formRef.current);
  }, []);

  const isPending = isSubmitting || outcome.isBusy;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: hasDraftChanges,
    isPending,
    isUnresolved: outcome.isUnresolved,
  });

  const ruleFindings = useRelationshipRuleFindings(edgeSignature);
  const ruleReasonId = useId();
  const roleReasonId = useId();
  const unchangedReasonId = useId();
  const reportSaveError = useRelationshipSaveErrorReporter({
    form,
    onGone: onSaved,
    onRuleFindings: ruleFindings.report,
    revealField: (field) => {
      if (EDIT_HIDDEN_FIELDS.has(field)) return false;
      if (isRelationshipEditAdvancedField(field)) setAdvancedOpen(true);
      bookSections.revealField(field);
      return true;
    },
  });
  const editSave = useRelationshipEditSave({
    onEdgeSaved: ruleFindings.clear,
    onLaterInput: (stored) => {
      setLaterInput(true);
      setConfirmed(stored);
    },
    onSaved,
    outcome,
    readValues: () => form.getValues(),
    relationship: editBook.relationshipAfterRemovals,
    reportSaveError,
    sourceCharacterId: desiredSourceId,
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

  const submit = handleSubmit((values) => {
    setLaterInput(false);
    return editSave.save(values, {
      confirmWarnings: ruleConfirmation?.isConfirmed === true,
      roles: {
        firstLabelCharacterId: original.sourceCharacterId,
        sourceCharacterId: editType.sourceCharacterId,
      },
    });
  }, bookSections.openErrorSections);

  function requestSave() {
    if (isPending || outcome.isUnresolved) return;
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

  const isUnchanged = !hasDraftChanges && !editSave.isPartiallySaved;

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={requestSave} ref={formRef}>
      <FormDialogBody>
        <RefetchErrorBanner message={tForm("errors.refetch")} state={refetchError} />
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
            isSubmitting={isPending}
            onRemoved={editBook.markRemoved}
            register={register}
            relationshipId={relationship.id}
            sections={bookSections}
            statusRef={bookStatusRef}
          />
        )}
        <RelationshipFormRootError message={errors.root?.server?.message} />
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <RelationshipEditorFooter
        isBusy={isPending}
        notice={
          <>
            {editSave.isPartiallySaved && outcome.notice === null ? (
              <RelationshipPartialSaveNotice isPending={isPending} onRetry={requestSave} />
            ) : null}
            {isUnchanged ? (
              <p className="text-xs text-muted-foreground sm:text-right" id={unchangedReasonId}>
                {tForm("noChanges")}
              </p>
            ) : null}
          </>
        }
      >
        <RelationshipEditorAction
          disabled={isPending}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {tForm("cancel")}
        </RelationshipEditorAction>
        <RelationshipEditorAction
          aria-describedby={isUnchanged ? unchangedReasonId : saveHold?.reasonId}
          aria-disabled={saveHold === null ? undefined : true}
          disabled={isPending || isUnchanged || outcome.isUnresolved}
          loading={isPending}
          type="submit"
        >
          {tForm("save")}
        </RelationshipEditorAction>
        {saveHold?.kind === "role" ? (
          <span className="sr-only" id={roleReasonId}>
            {t("role.required")}
          </span>
        ) : null}
      </RelationshipEditorFooter>
      <RelationshipBookChangeDialog {...editBook.changeDialog} />
    </FormDialogForm>
  );
}
