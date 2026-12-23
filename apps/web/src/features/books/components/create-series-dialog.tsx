"use client";

import type { Nullable, SeriesView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DuplicateNameChoice } from "@/components/duplicate-name-choice";
import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import type { AuthorSelection, SeriesSelection } from "../model/create-book-form";

import { findSeriesByName } from "../api/find-series-by-name";
import {
  newSeriesFormDefaults,
  type SeriesFormValues,
  toNewSeriesInput,
} from "../model/series-form";
import { toExistingSeriesSelection } from "../model/series-selection";
import { SeriesForm, type SeriesFormApi } from "./series-form";

type CreateSeriesDialogProps = DeferredSeriesProps & {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type DeferredSeriesProps = {
  authorSelections: AuthorSelection[];
  initialName: string;
  onConfirm: (selection: SeriesSelection) => void;
};

type DuplicateSeries = { existing: SeriesView; form: SeriesFormApi };

export function CreateSeriesDialog({
  authorSelections,
  initialName,
  onConfirm,
  onOpenChange,
  open,
}: CreateSeriesDialogProps) {
  const t = useTranslations("common.form.deferred");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("hint")}
      size="standard"
      title={t("newSeries")}
    >
      <CreateSeriesForm
        {...dialog.form}
        authorSelections={authorSelections}
        initialName={initialName}
        onConfirm={onConfirm}
      />
    </FormDialogFrame>
  );
}

function CreateSeriesForm({
  authorSelections,
  initialName,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: DeferredSeriesProps & FormDialogControls) {
  const t = useTranslations("common.form");
  const mountedRef = useMountedRef();
  const isCheckingRef = useRef(false);
  const [isChecking, setChecking] = useState(false);
  const [hasCheckFailed, setCheckFailed] = useState(false);
  const [duplicate, setDuplicate] = useState<Nullable<DuplicateSeries>>(null);
  const [defaults] = useState(() =>
    newSeriesFormDefaults({ authors: authorSelections, name: initialName }),
  );

  async function addDraft(values: SeriesFormValues, form: SeriesFormApi) {
    if (isCheckingRef.current) return;
    const session = captureSession();
    isCheckingRef.current = true;
    setCheckFailed(false);
    setDuplicate(null);
    setChecking(true);
    try {
      const existing = await findSeriesByName(values.name);
      if (!mountedRef.current || !isCurrentSession(session)) return;
      if (existing !== null) {
        setDuplicate({ existing, form });
        return;
      }
      onConfirm({
        authors: values.authors,
        draft: toNewSeriesInput(values),
        kind: "new",
        name: values.name,
      });
      onDone();
    } catch {
      if (mountedRef.current) setCheckFailed(true);
    } finally {
      isCheckingRef.current = false;
      if (mountedRef.current) setChecking(false);
    }
  }

  return (
    <SeriesForm
      defaults={defaults}
      mode="create"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={(values, form) => void addDraft(values, form)}
      outcome={{ isBusy: isChecking, isUnresolved: false, notice: null }}
      submitLabel={t("deferred.addToDraft")}
    >
      {hasCheckFailed ? <FormBanner variant="error">{t("errors.load")}</FormBanner> : null}
      {duplicate === null ? null : (
        <DuplicateNameChoice
          message={t("duplicate.series")}
          onRename={() => {
            setDuplicate(null);
            duplicate.form.setFocus("name", { shouldSelect: true });
          }}
          onSelect={() => {
            onConfirm(toExistingSeriesSelection(duplicate.existing));
            onDone();
          }}
          selectLabel={t("duplicate.selectSeries")}
        />
      )}
    </SeriesForm>
  );
}
