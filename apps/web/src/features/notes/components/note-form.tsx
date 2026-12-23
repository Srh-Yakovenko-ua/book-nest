"use client";

import type { FormEvent, ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useWatch } from "react-hook-form";

import type { FormDialogControls } from "@/hooks/use-form-dialog";
import type { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { FormAdditionalOptions } from "@/components/form-additional-options";
import { FormBookChangeDialog } from "@/components/form-book-change-dialog";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";

import type { NoteDraft } from "../hooks/use-note-rejection";
import type { NoteFormInput, NoteFormValues } from "../model/note-form-schema";
import type { NoteFormTarget } from "../model/note-form-target";

import { useNoteForm } from "../hooks/use-note-form";
import { hasNoteDetails } from "../model/note-form-schema";
import { fixedCharacterOf, initialEntityOf } from "../model/note-form-target";
import { NoteCharacterField } from "./note-character-field";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";
import {
  NoteCategoryFields,
  NoteFlagFields,
  NoteTextField,
  NoteTitleField,
} from "./note-form-fields";
import { NoteChapterSlot, NoteEntitySlot, NoteLocationSlot } from "./note-form-slots";

export type NoteSubmission = NoteDraft & { isRepeatConfirmed: boolean };

type NoteFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  baseline: NoteFormInput;
  children: (actions: { isRepeatDisabled: boolean; submitRepeat: () => void }) => ReactNode;
  onSubmit: (values: NoteFormValues, submission: NoteSubmission) => void;
  outcome: Pick<ReturnType<typeof useSubmissionOutcome>, "isBusy" | "isUnresolved">;
  submitLabel: string;
  target: NoteFormTarget;
};

const BOOK_FIELD_SELECTOR = `#${NOTE_FORM_FIELD_IDS.entity}, [aria-labelledby="${NOTE_FORM_FIELD_IDS.entityLabel}"] button`;

export function NoteForm({
  baseline,
  children,
  onCancel,
  onDraftChange,
  onSubmit,
  outcome,
  submitLabel,
  target,
}: NoteFormProps) {
  const tCharacters = useTranslations("notes.form.characters");
  const tForm = useTranslations("common.form");
  const formRef = useRef<HTMLFormElement>(null);
  const [refocusCount, setRefocusCount] = useState(0);
  const isEdit = target.mode === "edit";
  const entityType = target.mode === "pick" ? target.entityType : target.entity.type;
  const fixedCharacter = fixedCharacterOf(target);
  const { bookContext, form, isChanged, pageMax, selectedBookId } = useNoteForm({
    baseline,
    entityType,
    fixedCharacterId: fixedCharacter?.id ?? null,
  });
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    register,
  } = form;
  const hasGoneCharacters = useWatch({
    compute: ({ characters }: NoteFormInput) =>
      characters.some(({ isUnavailable }) => isUnavailable === true),
    control,
  });
  const needsDetails =
    hasGoneCharacters ||
    bookContext.characterCheck.kind !== "settled" ||
    errors.category !== undefined ||
    errors.chapter !== undefined ||
    errors.characters !== undefined ||
    errors.customCategory !== undefined ||
    errors.title !== undefined;
  const isUnchangedEdit = isEdit && !isChanged;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isChanged,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount + refocusCount,
    containerRef: formRef,
    isBusy: outcome.isBusy,
  });

  function submit({
    event,
    isRepeatConfirmed,
  }: {
    event?: FormEvent<HTMLFormElement>;
    isRepeatConfirmed: boolean;
  }) {
    if (bookContext.isUnsettled) return;
    void handleSubmit((values) =>
      onSubmit(values, {
        form,
        isRepeatConfirmed,
        recheckCharacters: bookContext.recheckCharacters,
        refocusInvalid: () => setRefocusCount((count) => count + 1),
      }),
    )(event);
  }

  return (
    <>
      <FormDialogForm
        isBusy={outcome.isBusy}
        onSubmit={(event) => submit({ event, isRepeatConfirmed: false })}
        ref={formRef}
      >
        <FormDialogBody>
          <NoteEntitySlot
            bookChoices={target.mode === "pick" ? (target.character?.books ?? null) : null}
            control={control}
            entityType={entityType}
            errors={errors}
            linkedEntity={initialEntityOf(target)}
            onBookRequest={bookContext.requestBookChange}
          />
          {fixedCharacter === undefined ? null : (
            <p className="text-sm wrap-anywhere text-muted-foreground">
              {tCharacters("context", { name: fixedCharacter.name })}
            </p>
          )}
          <NoteTextField control={control} errors={errors} register={register} />
          <NoteLocationSlot
            control={control}
            entityType={entityType}
            errors={errors}
            pageMax={pageMax}
            savedLocation={
              target.mode === "edit" && !baseline.isSavedLocationRemoved ? target.note : null
            }
          />
          <NoteFlagFields control={control} group="spoiler" />
          <FormAdditionalOptions
            isInitiallyOpen={isEdit && hasNoteDetails(baseline)}
            needsAttention={needsDetails}
          >
            <NoteTitleField errors={errors} register={register} />
            <NoteCategoryFields control={control} errors={errors} register={register} />
            <NoteChapterSlot
              bookId={selectedBookId}
              control={control}
              entityType={entityType}
              errors={errors}
            />
            {entityType === "book" ? (
              <NoteCharacterField
                bookId={selectedBookId}
                check={bookContext.characterCheck}
                control={control}
                error={errors.characters}
                fixedCharacterId={fixedCharacter?.id ?? null}
                key={selectedBookId ?? "none"}
                onCharacterConfirmed={(character) => void bookContext.attachCharacter(character)}
                onRetryCheck={bookContext.retryCharacterCheck}
              />
            ) : null}
            <NoteFlagFields control={control} group="preferences" />
          </FormAdditionalOptions>
          {children({
            isRepeatDisabled: bookContext.isUnsettled,
            submitRepeat: () => submit({ isRepeatConfirmed: true }),
          })}
        </FormDialogBody>
        <FormDialogFooter
          hint={isUnchangedEdit ? tForm("noChanges") : undefined}
          isBusy={outcome.isBusy}
          isSubmitDisabled={isUnchangedEdit || outcome.isUnresolved || bookContext.isUnsettled}
          onCancel={onCancel}
          submitLabel={submitLabel}
        />
      </FormDialogForm>
      <FormBookChangeDialog
        {...bookContext.bookChangeGuard}
        bookFieldSelector={BOOK_FIELD_SELECTOR}
      />
    </>
  );
}
