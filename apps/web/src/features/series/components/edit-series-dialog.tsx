"use client";

import type { Nullable, SeriesView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import {
  SeriesForm,
  type SeriesFormApi,
  seriesFormDefaults,
  seriesFormPatch,
  type SeriesFormValues,
} from "@/features/books";
import { useReadFreshSeries } from "@/features/books/api/use-read-fresh-series";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useRefreshChangedSeries, useUpdateSeries } from "../api/use-update-series";
import { useSeriesRejection } from "../hooks/use-series-rejection";

type EditSeriesDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  series: SeriesView;
};

export function EditSeriesDialog({
  onCloseAutoFocus,
  onOpenChange,
  open,
  series,
}: EditSeriesDialogProps) {
  const t = useTranslations("series.editDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <EditSeriesForm {...dialog.form} series={series} />
    </FormDialogFrame>
  );
}

function EditSeriesForm({
  onCancel,
  onDone,
  onDraftChange,
  series,
}: FormDialogControls & { series: SeriesView }) {
  const t = useTranslations("series.editDialog");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("series.toast");
  const updateSeries = useUpdateSeries(series.id);
  const refreshChangedSeries = useRefreshChangedSeries();
  const readFreshSeries = useReadFreshSeries();
  const outcome = useSubmissionOutcome();
  const explainRejection = useSeriesRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(() => seriesFormDefaults(series));

  function save(values: SeriesFormValues, form: SeriesFormApi) {
    const patch = seriesFormPatch({ baseline, current: values });
    if (patch === null) return;
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(t("genericError"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(tToast("updated")), write: result });
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setHasLaterInput(true);
      },
      readInput: () => form.getValues(),
      refreshVerified: refreshChangedSeries,
      verify: async () => {
        const saved = seriesFormDefaults(await readFreshSeries(series.id));
        const remaining = seriesFormPatch({ baseline: saved, current: values });
        return !Object.keys(patch).some((field) => remaining !== null && field in remaining);
      },
      write: () => updateSeries.mutateAsync(patch),
    });
  }

  return (
    <SeriesForm
      areAuthorsDerived={series.booksInSeries > 0}
      defaults={baseline}
      mode="edit"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={save}
      outcome={outcome}
      submitLabel={tForm("save")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
    </SeriesForm>
  );
}
