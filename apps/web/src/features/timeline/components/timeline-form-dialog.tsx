"use client";

import type { Nullable, TimelineView } from "@app/shared";

import {
  pickAvailablePaletteColor,
  TIMELINE_ERROR_CODES,
  TIMELINE_INPUT_LIMITS,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import {
  applyMappedFieldErrors,
  HTTP_STATUS,
  isApiErrorCode,
  isApiErrorStatus,
} from "@/lib/api-errors";
import { isPatchSaved } from "@/lib/is-patch-saved";

import type { TimelineFormValues } from "../model/timeline-form-schema";

import { invalidateTimelineLineQueries } from "../api/timeline-keys";
import { readBookTimelines } from "../api/use-book-timelines";
import { useCreateTimeline } from "../api/use-create-timeline";
import { useUpdateTimeline } from "../api/use-update-timeline";
import {
  buildTimelineFormSchema,
  timelineFormPatch,
  timelineFormValuesToInput,
} from "../model/timeline-form-schema";
import { TimelineColorPicker } from "./timeline-color-picker";

type TimelineFormDialogProps = {
  bookId: string;
  onClose: () => void;
  timeline?: TimelineView;
  timelines: TimelineView[];
};

export function TimelineFormDialog({
  bookId,
  onClose,
  timeline,
  timelines,
}: TimelineFormDialogProps) {
  const t = useTranslations("timeline.manage");
  const isEdit = timeline !== undefined;
  const dialog = useFormDialog({ onClose, open: true });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("createDescription")}
      size="standard"
      title={isEdit ? t("editTitle") : t("createTitle")}
    >
      <TimelineForm {...dialog.form} bookId={bookId} timeline={timeline} timelines={timelines} />
    </FormDialogFrame>
  );
}

function TimelineForm({
  bookId,
  onCancel,
  onDone,
  onDraftChange,
  timeline,
  timelines,
}: FormDialogControls & Omit<TimelineFormDialogProps, "onClose">) {
  const t = useTranslations("timeline.manage");
  const tForm = useTranslations("common.form");
  const tErrors = useTranslations("timeline.errors");
  const tToast = useTranslations("timeline.toast");
  const queryClient = useQueryClient();
  const createTimeline = useCreateTimeline();
  const updateTimeline = useUpdateTimeline();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setLaterInput] = useState(false);
  const [baseline, setBaseline] = useState<TimelineFormValues>(() => ({
    colorKey:
      timeline?.colorKey ??
      pickAvailablePaletteColor(
        timelines.flatMap((line) => (line.colorKey === null ? [] : [line.colorKey])),
      ),
    description: timeline?.description ?? "",
    name: timeline?.name ?? "",
  }));

  const form = useForm<TimelineFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(
      buildTimelineFormSchema({
        descriptionTooLong: tErrors("tooLong", { max: TIMELINE_INPUT_LIMITS.descriptionMax }),
        nameEmpty: t("nameRequired"),
        nameTooLong: tErrors("tooLong", { max: TIMELINE_INPUT_LIMITS.nameMax }),
      }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    register,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = timelineFormPatch({ baseline, current }) !== null;
  const isUnchangedEdit = timeline !== undefined && !isDirty;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, TIMELINE_ERROR_CODES.duplicateName)) {
      form.setError("name", { message: t("duplicateName"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("errors.gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) =>
        field === "name" || field === "description"
          ? { message: tForm("errors.invalidValue"), path: field }
          : null,
    });
    return isFullyHandled ? null : tForm("errors.fallback");
  }

  function rejectSave({ error, isMounted }: { error: unknown; isMounted: boolean }) {
    if (isMounted) setFormError(explainRejection(error));
    else toast.error(tToast("lineError"));
  }

  function create(values: TimelineFormValues) {
    void outcome.submit({
      onRejected: rejectSave,
      onSaved: ({ isMounted }) => {
        toast.success(tToast("lineCreated"));
        if (isMounted) onDone();
      },
      refreshVerified: null,
      verify: null,
      write: () => createTimeline.mutateAsync({ bookId, input: timelineFormValuesToInput(values) }),
    });
  }

  function update({ timelineId, values }: { timelineId: string; values: TimelineFormValues }) {
    const patch = timelineFormPatch({ baseline, current: values });
    if (patch === null) return;
    void outcome.submit({
      onRejected: rejectSave,
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(tToast("lineUpdated"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setLaterInput(true);
      },
      readInput: () => form.getValues(),
      refreshVerified: () => invalidateTimelineLineQueries(queryClient, { bookId }),
      verify: async () => {
        const { timelines: lines } = await readBookTimelines({ bookId, bulk: null });
        const record = lines.find((line) => line.id === timelineId);
        return record !== undefined && isPatchSaved({ patch, record });
      },
      write: () => updateTimeline.mutateAsync({ bookId, input: patch, timelineId }),
    });
  }

  function save(values: TimelineFormValues) {
    if (outcome.isUnresolved) return;
    setFormError(null);
    setLaterInput(false);
    if (timeline === undefined) create(values);
    else update({ timelineId: timeline.id, values });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void form.handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="timeline-name" requirement="required">
            {t("nameLabel")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.name ? "timeline-name-error" : undefined}
            aria-invalid={errors.name !== undefined}
            aria-required
            autoComplete="off"
            className="h-10"
            id="timeline-name"
            maxLength={TIMELINE_INPUT_LIMITS.nameMax}
            placeholder={t("namePlaceholder")}
            {...register("name")}
          />
          <FieldError error={errors.name} id="timeline-name-error" />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="timeline-description" requirement="optional">
            {t("descriptionLabel")}
          </FormFieldLabel>
          <Textarea
            aria-describedby={
              errors.description
                ? "timeline-description-error timeline-description-counter"
                : "timeline-description-counter"
            }
            aria-invalid={errors.description !== undefined}
            id="timeline-description"
            maxLength={TIMELINE_INPUT_LIMITS.descriptionMax}
            placeholder={t("descriptionPlaceholder")}
            rows={4}
            {...register("description")}
          />
          <div className="flex items-center justify-between gap-2">
            <FieldError error={errors.description} id="timeline-description-error" />
            <span
              className="ml-auto text-xs text-muted-foreground tabular-nums"
              id="timeline-description-counter"
            >
              {current.description.length} / {TIMELINE_INPUT_LIMITS.descriptionMax}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label id="timeline-color-label">{t("markerLabel")}</Label>
          <Controller
            control={control}
            name="colorKey"
            render={({ field }) => (
              <TimelineColorPicker
                labelledBy="timeline-color-label"
                name={current.name}
                onChange={field.onChange}
                value={field.value}
              />
            )}
          />
        </div>

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isUnchangedEdit || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={timeline === undefined ? t("submitCreate") : tForm("save")}
      />
    </FormDialogForm>
  );
}
