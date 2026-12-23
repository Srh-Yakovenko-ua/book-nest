"use client";

import type { Nullable } from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { useForm, type UseFormReturn, useWatch } from "react-hook-form";

import type { FormDialogControls } from "@/hooks/use-form-dialog";
import type { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";

import type { TagFormValues } from "../model/tag-form";

import { createTagFormSchema, isTagFormChanged } from "../model/tag-form";
import { TagFormFields } from "./tag-form-fields";

export type TagFormApi = UseFormReturn<TagFormValues>;

type TagFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  defaults: TagFormValues;
  formError: Nullable<string>;
  hasLaterInput?: boolean;
  mode: "create" | "edit";
  onSubmit: (values: TagFormValues, form: TagFormApi) => void;
  outcome: Pick<ReturnType<typeof useSubmissionOutcome>, "isBusy" | "isUnresolved" | "notice">;
  submitLabel: string;
};

export function TagForm({
  defaults,
  formError,
  hasLaterInput = false,
  mode,
  onCancel,
  onDraftChange,
  onSubmit,
  outcome,
  submitLabel,
}: TagFormProps) {
  const tErrors = useTranslations("tags.errors");
  const tForm = useTranslations("common.form");
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm<TagFormValues>({
    defaultValues: defaults,
    mode: "onTouched",
    resolver: zodResolver(
      createTagFormSchema({
        descriptionHtml: tForm("errors.htmlDescription"),
        descriptionTooLong: tErrors("descriptionTooLong"),
        nameInvalidChars: tErrors("nameInvalidChars"),
        nameRequired: tErrors("nameRequired"),
        nameTooLong: tErrors("nameTooLong"),
        nameTooShort: tErrors("nameTooShort"),
      }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    register,
  } = form;
  const isDirty = isTagFormChanged({
    baseline: defaults,
    current: { ...defaults, ...useWatch({ control }) },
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
        <TagFormFields
          control={control}
          errors={errors}
          idPrefix={`${mode}-tag`}
          register={register}
        />
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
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
