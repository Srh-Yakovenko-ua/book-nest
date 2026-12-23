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

import type { ListFormInput, ListFormValues } from "../model/list-form";

import { listFormPatch, ListFormSchema } from "../model/list-form";
import { ListFormFields } from "./list-form-fields";

export type ListFormApi = UseFormReturn<ListFormInput, unknown, ListFormValues>;

type ListFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  children?: ReactNode;
  defaults: ListFormInput;
  mode: "create" | "edit";
  onSubmit: (values: ListFormValues, form: ListFormApi) => void;
  outcome: Pick<ReturnType<typeof useSubmissionOutcome>, "isBusy" | "isUnresolved" | "notice">;
  submitLabel: string;
};

export function ListForm({
  children,
  defaults,
  mode,
  onCancel,
  onDraftChange,
  onSubmit,
  outcome,
  submitLabel,
}: ListFormProps) {
  const tForm = useTranslations("common.form");
  const tErrors = useTranslations("lists.manage.errors");
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm<ListFormInput, unknown, ListFormValues>({
    defaultValues: defaults,
    mode: "onTouched",
    resolver: useLocalizedResolver(ListFormSchema, { name: { required: tErrors("nameRequired") } }),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    register,
  } = form;
  const current = useWatch({ control });
  const isDirty =
    listFormPatch({
      baseline: defaults,
      current: { ...defaults, ...current },
    }) !== null;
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
        <ListFormFields control={control} errors={errors} register={register} />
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
