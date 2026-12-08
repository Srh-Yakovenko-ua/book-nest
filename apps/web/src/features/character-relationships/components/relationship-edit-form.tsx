"use client";

import type { CharacterRelationshipDetailsView, Nullable, RelationshipCategory } from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipAuthoringSubject,
  RelationshipDraftState,
} from "../model/relationship-authoring";
import type { RelationshipBookStep } from "../model/relationship-book-step";
import type {
  RelationshipFormInput,
  RelationshipFormValues,
} from "../model/relationship-form-schema";
import type { RelationshipRuleConfirmation } from "../model/use-relationship-rule-findings";

import {
  defaultRelationshipBookId,
  toRelationshipEditBookStep,
} from "../model/relationship-book-step";
import { focusFirstRelationshipControl } from "../model/relationship-editor-focus";
import {
  findRelationshipBookState,
  relationshipBookStateDefaults,
  relationshipEditDefaults,
  toRelationshipEdgeSignature,
} from "../model/relationship-form-input";
import { buildRelationshipFormSchema } from "../model/relationship-form-schema";
import { toRelationshipRuleVerdict } from "../model/relationship-rule-findings";
import { toRelationshipFocusCharacterId } from "../model/relationship-scope";
import { useRelationshipEditRuleCheck } from "../model/use-relationship-edit-rule-check";
import { useRelationshipEditSave } from "../model/use-relationship-edit-save";
import { useRelationshipFormMessages } from "../model/use-relationship-form-messages";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { useRelationshipRuleFindings } from "../model/use-relationship-rule-findings";
import { useRelationshipSaveErrorReporter } from "../model/use-relationship-save-error-reporter";
import { RelationshipBookField } from "./relationship-book-field";
import { RelationshipBookStateFields } from "./relationship-book-state-fields";
import { RelationshipFormRootError } from "./relationship-form-root-error";
import { RelationshipLabelFields } from "./relationship-label-fields";
import { RelationshipPartialSaveNotice } from "./relationship-partial-save-notice";
import { RelationshipParticipants } from "./relationship-participants";
import { RelationshipRuleNotice } from "./relationship-rule-notice";
import { RelationshipRuleStatus } from "./relationship-rule-status";
import { RelationshipTypeFields } from "./relationship-type-fields";
import { RemoveRelationshipBookStateDialog } from "./remove-relationship-book-state-dialog";

const EDIT_FORM_IDS = {
  bookHeading: "relationship-edit-book-heading",
} as const;

const EDIT_HIDDEN_FIELDS: ReadonlySet<string> = new Set(["directionality", "source", "target"]);

type EditSaveHold = {
  kind: "rule" | "unconfirmed";
  reasonId: string;
};

type RelationshipEditFormProps = {
  onCancel: () => void;
  onDraftChange: (draft: RelationshipDraftState) => void;
  onSaved: () => void;
  presetBookId?: string;
  relationship: CharacterRelationshipDetailsView;
  subject: RelationshipAuthoringSubject;
};

type StateRemoval = {
  bookId: string;
  open: boolean;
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
  const labels = useRelationshipLabels();
  const bookStep = toRelationshipEditBookStep({ ...subject, relationship });
  const [removal, setRemoval] = useState<Nullable<StateRemoval>>(null);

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
    clearErrors,
    control,
    formState: { errors, isDirty, isSubmitting },
    handleSubmit,
    register,
    resetField,
    setFocus,
    setValue,
  } = form;
  const [category, type, customType, bookId] = useWatch({
    control,
    name: ["category", "type", "customType", "bookId"],
  });
  const edgeSignature = toRelationshipEdgeSignature({
    category,
    customType,
    source: null,
    target: null,
    type,
  });
  const storedState = findRelationshipBookState({ bookId, relationship });
  const selectedBookTitle = toBookTitle({ bookId, step: bookStep });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    focusFirstRelationshipControl(formRef.current);
  }, []);

  useEffect(() => {
    onDraftChange({ isDirty, isPending: isSubmitting });
  }, [isDirty, isSubmitting, onDraftChange]);

  const ruleFindings = useRelationshipRuleFindings(edgeSignature);
  const ruleReasonId = useId();
  const reportSaveError = useRelationshipSaveErrorReporter({
    form,
    mode: "edit",
    onGone: onSaved,
    onRuleFindings: ruleFindings.report,
    revealField: (field) => !EDIT_HIDDEN_FIELDS.has(field),
  });
  const editSave = useRelationshipEditSave({
    onEdgeSaved: ruleFindings.clear,
    onSaved,
    relationship,
    reportSaveError,
  });
  const ruleCheck = useRelationshipEditRuleCheck({ stored: editSave.storedRelationship, type });
  const ruleVerdict = toRelationshipRuleVerdict({
    check: ruleCheck.findings,
    server: ruleFindings.server,
  });
  const ruleConfirmation = ruleFindings.toConfirmation(ruleVerdict);
  const ruleCandidate = type === null ? null : labels.edgeType({ customType, type });
  const saveHold = toEditSaveHold({
    confirmation: ruleConfirmation,
    isRuleBlocked: ruleVerdict?.severity === "block",
    ruleReasonId,
  });

  function changeCategory(next: RelationshipCategory) {
    setValue("category", next, { shouldDirty: true });
    setValue("type", next === "custom" ? "custom" : null, { shouldDirty: true });
    clearErrors(["type", "customType"]);
  }

  function changeBook(next: Nullable<string>) {
    setValue("bookId", next, { shouldDirty: true });
    setValue(
      "bookState",
      relationshipBookStateDefaults(findRelationshipBookState({ bookId: next, relationship })),
      { shouldDirty: true },
    );
    clearErrors("bookState");
  }

  function closeRemoval() {
    setRemoval((current) => (current === null ? null : { ...current, open: false }));
  }

  const submit = handleSubmit((values) =>
    editSave.save(values, { confirmWarnings: ruleConfirmation?.isConfirmed === true }),
  );

  function focusSaveHold({ kind }: EditSaveHold) {
    switch (kind) {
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
    <>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          if (isSubmitting) {
            event.preventDefault();
            return;
          }
          if (saveHold !== null) {
            event.preventDefault();
            focusSaveHold(saveHold);
            return;
          }
          void submit(event);
        }}
        ref={formRef}
      >
        <div className="-mx-1 flex min-h-0 flex-col gap-5 overflow-y-auto px-1 py-0.5">
          <div className="flex min-w-0 flex-col gap-2">
            <RelationshipParticipants
              edge={{
                directionality: relationship.directionality,
                source: {
                  avatar: null,
                  id: relationship.sourceCharacterId,
                  name: relationship.sourceCharacterName,
                },
                target: {
                  avatar: null,
                  id: relationship.targetCharacterId,
                  name: relationship.targetCharacterName,
                },
              }}
              focusCharacterId={toRelationshipFocusCharacterId(subject.scope)}
              size="dialog"
            />
            <p className="text-xs text-muted-foreground">{t("participants.locked")}</p>
          </div>
          <RelationshipTypeFields
            control={control}
            customDirectionality={relationship.directionality}
            errors={errors}
            onCategoryChange={changeCategory}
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
                related={{ firstId: relationship.sourceCharacterId, items: ruleCheck.items }}
                verdict={ruleVerdict}
              />
            </div>
          )}
          <RelationshipRuleStatus verdict={ruleCandidate === null ? null : ruleVerdict} />
          <RelationshipLabelFields
            control={control}
            defaultOpen={relationship.sourceLabel !== null || relationship.targetLabel !== null}
            errors={errors}
            names={{
              source: relationship.sourceCharacterName,
              target: relationship.targetCharacterName,
            }}
          />
          <Separator />
          <section
            aria-labelledby={EDIT_FORM_IDS.bookHeading}
            className="flex min-w-0 flex-col gap-5"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-base font-medium text-foreground" id={EDIT_FORM_IDS.bookHeading}>
                {t("book.heading")}
              </h3>
              <p className="text-xs text-muted-foreground">{t("book.editHint")}</p>
            </div>
            <RelationshipBookField
              control={control}
              error={errors.bookId}
              noBookLabel={t("book.noneEdit")}
              onBookChange={changeBook}
              step={bookStep}
            />
            {bookId === null ? null : (
              <>
                {storedState === null ? (
                  <p className="text-sm text-muted-foreground">{t("book.noState")}</p>
                ) : null}
                <RelationshipBookStateFields
                  control={control}
                  errors={errors}
                  register={register}
                />
                {storedState === null ? null : (
                  <Button
                    className="self-start"
                    disabled={isSubmitting}
                    onClick={() => setRemoval({ bookId: storedState.bookId, open: true })}
                    size="sm"
                    type="button"
                    variant="destructive"
                  >
                    {t("book.remove")}
                  </Button>
                )}
              </>
            )}
          </section>
          <RelationshipFormRootError message={errors.root?.server?.message} />
        </div>
        {editSave.isPartiallySaved ? (
          <RelationshipPartialSaveNotice isPending={isSubmitting} onRetry={() => void submit()} />
        ) : null}
        <DialogFooter className="shrink-0">
          <Button disabled={isSubmitting} onClick={onCancel} type="button" variant="secondary">
            {t("actions.cancel")}
          </Button>
          <Button
            aria-describedby={saveHold?.reasonId}
            aria-disabled={saveHold === null ? undefined : true}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            disabled={isSubmitting || !isDirty}
            loading={isSubmitting}
            type="submit"
          >
            {t("actions.save")}
          </Button>
        </DialogFooter>
      </form>

      {removal === null ? null : (
        <RemoveRelationshipBookStateDialog
          bookId={removal.bookId}
          bookTitle={selectedBookTitle}
          onClose={closeRemoval}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            setFocus("bookState.description");
          }}
          onRemoved={() => {
            resetField("bookState", { defaultValue: relationshipBookStateDefaults(null) });
            closeRemoval();
          }}
          open={removal.open}
          relationshipId={relationship.id}
        />
      )}
    </>
  );
}

function toBookTitle({
  bookId,
  step,
}: {
  bookId: Nullable<string>;
  step: RelationshipBookStep;
}): Nullable<string> {
  if (bookId === null) return null;
  if (step.kind === "fixed") return step.book.title;
  return step.options.find((option) => option.id === bookId)?.title ?? null;
}

function toEditSaveHold({
  confirmation,
  isRuleBlocked,
  ruleReasonId,
}: {
  confirmation: Nullable<RelationshipRuleConfirmation>;
  isRuleBlocked: boolean;
  ruleReasonId: string;
}): Nullable<EditSaveHold> {
  if (isRuleBlocked) return { kind: "rule", reasonId: ruleReasonId };
  if (confirmation === null || confirmation.isConfirmed) return null;
  return { kind: "unconfirmed", reasonId: confirmation.labelId };
}
