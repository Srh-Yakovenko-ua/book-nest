"use client";

import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { FormDialogControls } from "@/hooks/use-form-dialog";
import type { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";

import type { SeriesFormInput, SeriesFormValues } from "../model/series-form";

import { seriesFormPatch, SeriesFormSchema } from "../model/series-form";
import { SeriesFormFields } from "./series-form-fields";

export type SeriesFormApi = UseFormReturn<SeriesFormInput, unknown, SeriesFormValues>;

type SeriesFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  areAuthorsDerived?: boolean;
  children?: ReactNode;
  defaults: SeriesFormInput;
  mode: "create" | "edit";
  onSubmit: (values: SeriesFormValues, form: SeriesFormApi) => void;
  outcome: Pick<ReturnType<typeof useSubmissionOutcome>, "isBusy" | "isUnresolved" | "notice">;
  submitLabel: string;
};

export function SeriesForm({
  areAuthorsDerived = false,
  children,
  defaults,
  mode,
  onCancel,
  onDraftChange,
  onSubmit,
  outcome,
  submitLabel,
}: SeriesFormProps) {
  const tForm = useTranslations("common.form");
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm<SeriesFormInput, unknown, SeriesFormValues>({
    defaultValues: defaults,
    mode: "onTouched",
    resolver: useLocalizedResolver(SeriesFormSchema, {
      name: { required: tForm("required.name") },
    }),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    register,
  } = form;
  const isDirty = useWatch({
    compute: (current: SeriesFormInput) =>
      seriesFormPatch({ baseline: defaults, current }) !== null,
    control,
  });
  const isUnchangedEdit = mode === "edit" && !isDirty;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit((values) => onSubmit(values, form))(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <SeriesFormFields
          areAuthorsDerived={areAuthorsDerived}
          control={control}
          errors={errors}
          register={register}
        />
        {children}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isUnchangedEdit || (mode === "create" && outcome.isUnresolved)}
        onCancel={onCancel}
        submitLabel={submitLabel}
      />
    </FormDialogForm>
  );
}
