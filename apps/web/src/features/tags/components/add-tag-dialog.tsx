"use client";

import type { Nullable } from "@app/shared";

import { DEFAULT_TAG_TYPE, TAG_COLOR_DEFAULT } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { TagFormValues } from "../model/tag-form";

import { useCreateTag } from "../api/use-create-tag";
import { useTagRejection } from "../hooks/use-tag-rejection";
import { TagForm, type TagFormApi } from "./tag-form";

const EMPTY_TAG_FORM: TagFormValues = {
  color: TAG_COLOR_DEFAULT,
  description: "",
  name: "",
  type: DEFAULT_TAG_TYPE,
};

type AddTagDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AddTagDialog({ onCloseAutoFocus, onOpenChange, open }: AddTagDialogProps) {
  const t = useTranslations("tags.tagDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("addSubtitle")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("addTitle")}
    >
      <AddTagForm {...dialog.form} />
    </FormDialogFrame>
  );
}

function AddTagForm({ onCancel, onDone, onDraftChange }: FormDialogControls) {
  const t = useTranslations("tags.tagDialog");
  const tErrors = useTranslations("tags.errors");
  const createTag = useCreateTag();
  const outcome = useSubmissionOutcome();
  const explainRejection = useTagRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);

  function create({ description, ...values }: TagFormValues, form: TagFormApi) {
    if (outcome.isUnresolved) return;
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(tErrors("createFailed"));
      },
      onSaved: ({ isMounted }) => {
        toast.success(t("addSuccess"));
        if (isMounted) onDone();
      },
      readInput: () => form.getValues(),
      refreshVerified: null,
      verify: null,
      write: () =>
        createTag.mutateAsync({ ...values, ...(description === "" ? {} : { description }) }),
    });
  }

  return (
    <TagForm
      defaults={EMPTY_TAG_FORM}
      formError={formError}
      mode="create"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={create}
      outcome={outcome}
      submitLabel={t("addSubmit")}
    />
  );
}
