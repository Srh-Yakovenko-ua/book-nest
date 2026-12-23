"use client";

import type { LoanHistoryDetailView, Nullable } from "@app/shared";

import { collapseHorizontalSpaces, LOAN_INPUT_LIMITS, LoanNoteSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormFieldLabel } from "@/components/form-field-label";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Textarea } from "@/components/ui/textarea";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { emptyToNull } from "@/lib/empty-to-null";

import { useLoanCorrection } from "../../model/use-loan-correction";
import { LoanCorrectionForm } from "./loan-correction-form";

type LoanNoteValues = { note: string };

const FIELD_IDS = {
  counter: "loan-history-note-counter",
  error: "loan-history-note-error",
  input: "loan-history-note",
} as const;

const LoanNoteFormSchema = z.object({ note: LoanNoteSchema });

export function LoanHistoryNoteForm({
  loan,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { loan: LoanHistoryDetailView }) {
  const t = useTranslations("loans.history.editNote");
  const tForm = useTranslations("common.form.errors");
  const [baseline, setBaseline] = useState(loan.note ?? "");
  const correction = useLoanCorrection({
    loanId: loan.id,
    messages: { error: t("error"), success: t("success") },
    onDone,
  });

  const form = useForm<LoanNoteValues, unknown, LoanNoteValues>({
    defaultValues: { note: baseline },
    mode: "onTouched",
    resolver: useLocalizedResolver(LoanNoteFormSchema),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setFocus,
    setValue,
  } = form;
  const note = useWatch({ control, name: "note" });

  function save(values: LoanNoteValues) {
    const saved = toStoredNote(values.note);
    correction.correct({
      isSaved: (fresh) => fresh.note === saved,
      mapFieldErrors: (error) =>
        applyMappedFieldErrors({
          error,
          form,
          targetOf: ({ field }) =>
            field === "note" ? { message: tForm("invalidValue"), path: field } : null,
        }).isFullyHandled,
      onLaterInput: () => setBaseline(values.note),
      payload: { note: saved },
      readInput: () => getValues(),
    });
  }

  function clearNote() {
    setValue("note", "", { shouldValidate: true });
    setFocus("note");
  }

  return (
    <LoanCorrectionForm
      correction={correction}
      isDirty={toStoredNote(note) !== toStoredNote(baseline)}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={() => void handleSubmit(save)()}
      submitCount={submitCount}
    >
      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={FIELD_IDS.input} requirement="optional">
          {t("label")}
        </FormFieldLabel>
        <Textarea
          aria-describedby={
            errors.note ? `${FIELD_IDS.error} ${FIELD_IDS.counter}` : FIELD_IDS.counter
          }
          aria-invalid={errors.note !== undefined}
          id={FIELD_IDS.input}
          maxLength={LOAN_INPUT_LIMITS.noteMax}
          placeholder={t("placeholder")}
          {...register("note")}
        />
        <FieldError error={errors.note} id={FIELD_IDS.error} />
        <div className="flex items-center justify-between gap-2">
          <Button
            className="-ml-2.5 max-sm:min-h-11"
            disabled={note === ""}
            onClick={clearNote}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("clear")}
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums" id={FIELD_IDS.counter}>
            {note.length}/{LOAN_INPUT_LIMITS.noteMax}
          </span>
        </div>
      </div>
    </LoanCorrectionForm>
  );
}

function toStoredNote(note: string): Nullable<string> {
  return emptyToNull(collapseHorizontalSpaces(note));
}
