"use client";

import type { CustomListCard, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { ListFormValues } from "../model/list-form";
import type { ListFormApi } from "./list-form";

import { readFreshList } from "../api/read-fresh-list";
import { useUpdateList } from "../api/use-update-list";
import { useListRejection } from "../hooks/use-list-rejection";
import { listFormDefaults, listFormPatch } from "../model/list-form";
import { ListForm } from "./list-form";

type EditListDialogProps = {
  list: CustomListCard;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function EditListDialog({
  list,
  onCloseAutoFocus,
  onOpenChange,
  open,
}: EditListDialogProps) {
  const t = useTranslations("lists.manage.edit");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <EditListForm {...dialog.form} list={list} />
    </FormDialogFrame>
  );
}

function EditListForm({
  list,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { list: CustomListCard }) {
  const t = useTranslations("lists.manage");
  const tForm = useTranslations("common.form");
  const updateList = useUpdateList(list.id);
  const outcome = useSubmissionOutcome();
  const explainRejection = useListRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(() => listFormDefaults(list));

  function save(values: ListFormValues, form: ListFormApi) {
    const patch = listFormPatch({ baseline, current: values });
    if (patch === null) return;
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(t("toast.error"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(t("toast.updated"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setHasLaterInput(true);
      },
      readInput: () => form.getValues(),
      verify: async () => {
        const saved = listFormDefaults(await readFreshList(list.id));
        return listFormPatch({ baseline: saved, current: { ...saved, ...values } }) === null;
      },
      write: () => updateList.mutateAsync(patch),
    });
  }

  return (
    <ListForm
      defaults={baseline}
      mode="edit"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={save}
      outcome={outcome}
      submitLabel={t("actions.save")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
    </ListForm>
  );
}
