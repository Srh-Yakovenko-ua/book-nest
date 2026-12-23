"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import {
  newSeriesFormDefaults,
  SeriesForm,
  type SeriesFormApi,
  type SeriesFormValues,
  toNewSeriesInput,
} from "@/features/books";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useCreateSeries } from "../api/use-create-series";
import { useSeriesRejection } from "../hooks/use-series-rejection";

type CreateSeriesDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function CreateSeriesDialog({
  onCloseAutoFocus,
  onOpenChange,
  open,
}: CreateSeriesDialogProps) {
  const t = useTranslations("series.dialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <CreateSeriesForm {...dialog.form} />
    </FormDialogFrame>
  );
}

function CreateSeriesForm({ onCancel, onDone, onDraftChange }: FormDialogControls) {
  const t = useTranslations("series.dialog");
  const tToast = useTranslations("series.toast");
  const createSeries = useCreateSeries();
  const outcome = useSubmissionOutcome();
  const explainRejection = useSeriesRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [defaults] = useState(() => newSeriesFormDefaults());

  function create(values: SeriesFormValues, form: SeriesFormApi) {
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(t("genericError"));
      },
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(tToast("created")), write: result });
        if (isMounted) onDone();
      },
      readInput: () => form.getValues(),
      refreshVerified: null,
      verify: null,
      write: () => createSeries.mutateAsync(toNewSeriesInput(values)),
    });
  }

  return (
    <SeriesForm
      defaults={defaults}
      mode="create"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={create}
      outcome={outcome}
      submitLabel={t("submit")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
    </SeriesForm>
  );
}
