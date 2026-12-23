"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { ListFormValues } from "../model/list-form";
import type { ListFormApi } from "./list-form";

import { useCreateList } from "../api/use-create-list";
import { useListRejection } from "../hooks/use-list-rejection";
import { EMPTY_LIST_FORM, toNewListInput } from "../model/list-form";
import { ListForm } from "./list-form";

type CreateListDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function CreateListDialog({ onCloseAutoFocus, onOpenChange, open }: CreateListDialogProps) {
  const t = useTranslations("lists.manage.create");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("subtitle")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <CreateListForm {...dialog.form} />
    </FormDialogFrame>
  );
}

function CreateListForm({ onCancel, onDone, onDraftChange }: FormDialogControls) {
  const t = useTranslations("lists.manage");
  const createList = useCreateList();
  const outcome = useSubmissionOutcome();
  const explainRejection = useListRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);

  function create(values: ListFormValues, form: ListFormApi) {
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(t("toast.createFailed"));
      },
      onSaved: ({ isMounted }) => {
        toast.success(t("toast.created"));
        if (isMounted) onDone();
      },
      readInput: () => form.getValues(),
      refreshVerified: null,
      verify: null,
      write: () => createList.mutateAsync(toNewListInput(values)),
    });
  }

  return (
    <ListForm
      defaults={EMPTY_LIST_FORM}
      mode="create"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={create}
      outcome={outcome}
      submitLabel={t("create.title")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
    </ListForm>
  );
}
