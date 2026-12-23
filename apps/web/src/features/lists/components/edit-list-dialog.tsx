"use client";

import type { CustomListDetail, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { isPatchSaved } from "@/lib/is-patch-saved";

import type { ListFormValues } from "../model/list-form";
import type { ListFormApi } from "./list-form";

import { readFreshList } from "../api/read-fresh-list";
import { useListCacheInvalidation } from "../api/use-list-cache";
import { useListForEdit } from "../api/use-list-for-edit";
import { useUpdateList } from "../api/use-update-list";
import { useListRejection } from "../hooks/use-list-rejection";
import { listFormDefaults, listFormPatch } from "../model/list-form";
import { ListForm } from "./list-form";

type EditListDialogProps = {
  list: { id: string };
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
      <EditListContent {...dialog.form} key={list.id} listId={list.id} />
    </FormDialogFrame>
  );
}

function EditListContent({ listId, ...controls }: FormDialogControls & { listId: string }) {
  const tErrors = useTranslations("common.form.errors");
  const query = useListForEdit(listId);

  if (query.data !== undefined) return <EditListForm {...controls} list={query.data} />;

  if (isApiErrorStatus(query.error, HTTP_STATUS.notFound)) {
    return (
      <FormDialogBody>
        <FormBanner variant="error">{tErrors("gone")}</FormBanner>
      </FormDialogBody>
    );
  }

  return (
    <FormDialogBody aria-busy={query.isFetching}>
      <RefetchErrorBanner
        message={tErrors("load")}
        state={
          query.isError
            ? { isRetrying: query.isFetching, onRetry: () => void query.refetch() }
            : null
        }
      />
      {query.isError ? null : (
        <>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </>
      )}
    </FormDialogBody>
  );
}

function EditListForm({
  list,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { list: CustomListDetail }) {
  const t = useTranslations("lists.manage");
  const tForm = useTranslations("common.form");
  const updateList = useUpdateList(list.id);
  const cache = useListCacheInvalidation(list.id);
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
      refreshVerified: cache.listEdited,
      verify: async () => isPatchSaved({ patch, record: await readFreshList(list.id) }),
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
