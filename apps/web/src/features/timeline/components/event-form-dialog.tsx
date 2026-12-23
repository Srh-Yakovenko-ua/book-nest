"use client";

import type {
  Nullable,
  TimelineEventView,
  TimelineReadingPosition,
  TimelineRelationType,
  TimelineView,
} from "@app/shared";
import type { ReactNode } from "react";
import type { FieldError as RhfFieldError } from "react-hook-form";

import {
  TIMELINE_ERROR_CODES,
  TIMELINE_EVENT_INPUT_LIMITS,
  TIMELINE_EVENT_TYPES,
  TIMELINE_IMPORTANCE_LEVELS,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
import { UiIcon } from "@/components/icons";
import { SuggestionCombobox } from "@/components/suggestion-combobox";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { FieldError } from "@/components/ui/field-error";
import { FormSectionCard } from "@/components/ui/form-section-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useBookChapters } from "@/features/books/api/use-book-chapters";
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
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { isPatchSaved } from "@/lib/is-patch-saved";

import type { TimelineEditorGuard } from "../model/editor-target-guard";
import type { EventFormMessages, EventFormValues } from "../model/event-form-schema";

import { useCreateEventRelation } from "../api/use-create-event-relation";
import { useCreateTimelineEvent } from "../api/use-create-timeline-event";
import { readTimelineEvent, useTimelineEvent } from "../api/use-timeline-event";
import { useTimelineLocations } from "../api/use-timeline-locations";
import {
  refreshAfterTimelineEventUpdate,
  useUpdateTimelineEvent,
} from "../api/use-update-timeline-event";
import { markerStyle } from "../model/color-key";
import {
  buildEventFormSchema,
  eventFormDefaults,
  eventFormNextInBatch,
  eventFormPatch,
  eventFormValuesToInput,
} from "../model/event-form-schema";
import { eventTypeMeta } from "../model/event-type-meta";
import { importanceMeta } from "../model/importance-meta";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { DEFAULT_RELATION_TYPE, EventRelationEditor } from "./event-relation-editor";
import { ResolvedByField } from "./resolved-by-field";

const THREAD_CHIP_VALUES = ["none", "open", "resolved"] as const;

const EVENT_FORM_IDS = {
  markerWarning: "event-marker-warning",
  resolvedByError: "event-resolved-by-error",
  resolvedByLabel: "event-resolved-by-label",
  timelineError: "event-timeline-error",
} as const;

const EVENT_SECTION_FIELDS = {
  details: ["description", "location", "personalNote"],
  place: ["chapter", "page", "storyTime"],
  thread: ["resolvedByEventId", "threadStatus"],
} as const satisfies Record<string, readonly (keyof EventFormValues)[]>;

const EVENT_TEXT_FIELDS = [
  "chapter",
  "description",
  "location",
  "personalNote",
  "storyTime",
  "summary",
  "title",
] as const satisfies readonly (keyof EventFormValues)[];

type EventFormDialogProps = {
  bookId: string;
  createTimelineId: Nullable<string>;
  editorGuard: TimelineEditorGuard;
  event?: TimelineEventView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  pagesCount: Nullable<number>;
  readingPosition: Nullable<TimelineReadingPosition>;
  timelines: TimelineView[];
};

type EventFormProps = FormDialogControls & Omit<EventFormDialogProps, "onOpenChange" | "open">;

type EventSubmitIntent = "another" | "close";

type RelationTargetDraft = {
  isRejected: boolean;
  sourceEventId: string;
  target: TimelineEventView;
};

type SectionKey = "details" | "place" | "relations" | "thread";

export function EventFormDialog({
  bookId,
  createTimelineId,
  editorGuard,
  event,
  onOpenChange,
  open,
  pagesCount,
  readingPosition,
  timelines,
}: EventFormDialogProps) {
  const t = useTranslations("timeline.form");
  const tRoot = useTranslations("timeline");
  const isEdit = event !== undefined;
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("createDescription")}
      size="long"
      title={isEdit ? tRoot("editEvent") : tRoot("newEvent")}
    >
      {open ? (
        <EventForm
          {...dialog.form}
          bookId={bookId}
          createTimelineId={createTimelineId}
          editorGuard={editorGuard}
          event={event}
          pagesCount={pagesCount}
          readingPosition={readingPosition}
          timelines={timelines}
        />
      ) : null}
    </FormDialogFrame>
  );
}

function EventForm({
  bookId,
  createTimelineId,
  editorGuard,
  event,
  onCancel,
  onDone,
  onDraftChange,
  pagesCount,
  readingPosition,
  timelines,
}: EventFormProps) {
  const t = useTranslations("timeline.form");
  const tForm = useTranslations("common.form");
  const tRoot = useTranslations("timeline");
  const tErrors = useTranslations("timeline.errors");
  const tToast = useTranslations("timeline.toast");
  const tType = useTranslations("timeline.eventType");
  const lineLabel = useTimelineLineLabel();

  const isEdit = event !== undefined;
  const queryClient = useQueryClient();
  const createEvent = useCreateTimelineEvent();
  const updateEvent = useUpdateTimelineEvent();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const shouldFocusTitleRef = useRef(false);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setLaterInput] = useState(false);
  const detailQuery = useTimelineEvent(isEdit ? event.id : null, null);

  const messages: EventFormMessages = {
    chapterTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.chapterMax }),
    descriptionTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.descriptionMax }),
    locationTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.locationMax }),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pagesCount ?? 0 }),
    pageNotPositive: tErrors("pageNotPositive"),
    pageNotWhole: tForm("errors.wholeNumber"),
    personalNoteTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax }),
    storyTimeTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.storyTimeMax }),
    summaryTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.summaryMax }),
    titleEmpty: tErrors("titleEmpty"),
    titleTooLong: tErrors("tooLong", { max: TIMELINE_EVENT_INPUT_LIMITS.titleMax }),
  };

  const [baseline, setBaseline] = useState(() =>
    isEdit
      ? eventFormDefaults({ event, timelineId: event.timelineId })
      : eventFormDefaults({ readingPosition, timelineId: createTimelineId }),
  );

  const form = useForm<EventFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(
      buildEventFormSchema({ messages, pagesCount, savedPage: event?.pageNumber ?? null }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, isDirty: isNewEventDirty, submitCount },
    register,
    setFocus,
    setValue,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const { chapter, description, location, page, personalNote, storyTime, summary, threadStatus } =
    current;

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(() => ({
    details:
      baseline.location !== "" || baseline.description !== "" || baseline.personalNote !== "",
    place: baseline.chapter !== "" || baseline.page !== null || baseline.storyTime !== "",
    relations: false,
    thread: baseline.threadStatus !== null,
  }));

  const chaptersQuery = useBookChapters(bookId, { enabled: openSections.place });
  const locationsQuery = useTimelineLocations(bookId, { enabled: openSections.details });

  const relationAddRef = useRef<HTMLButtonElement>(null);
  const [relationDraft, setRelationDraft] = useState<Nullable<RelationTargetDraft>>(null);
  const [relationType, setRelationType] = useState<TimelineRelationType>(DEFAULT_RELATION_TYPE);
  const createRelation = useCreateEventRelation();
  const isRelationAdded = detailQuery.data?.relations.outgoing.some(
    (entry) => entry.event.id === relationDraft?.target.id,
  );
  const pendingRelation =
    relationDraft !== null &&
    relationDraft.sourceEventId === event?.id &&
    relationDraft.target.bookId === bookId &&
    isRelationAdded !== true
      ? relationDraft
      : null;
  const isDirty = isEdit ? eventFormPatch({ baseline, current }) !== null : isNewEventDirty;
  const isUnchangedEdit = isEdit && !isDirty && pendingRelation === null;
  const isSubmitBlocked = createRelation.isPending || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isDirty || pendingRelation !== null,
    isPending: outcome.isBusy || createRelation.isPending,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    if (!shouldFocusTitleRef.current || outcome.isBusy) return;
    shouldFocusTitleRef.current = false;
    setFocus("title");
  });

  function toggleSection(key: SectionKey) {
    setOpenSections((opened) => ({ ...opened, [key]: !opened[key] }));
  }

  const placeSummary = joinSummary([
    chapter,
    page === null ? "" : tRoot("list.page", { page }),
    storyTime,
  ]);
  const detailsSummary = joinSummary([
    location,
    description === "" ? "" : t("hasDescription"),
    personalNote === "" ? "" : t("hasNote"),
  ]);
  const threadSummary = t(`threadChip.${threadStatus ?? "none"}`);

  function openInvalidSections() {
    const invalid = {
      details: hasInvalidField(EVENT_SECTION_FIELDS.details),
      place: hasInvalidField(EVENT_SECTION_FIELDS.place),
      thread: hasInvalidField(EVENT_SECTION_FIELDS.thread),
    };
    setOpenSections((opened) => ({
      details: opened.details || invalid.details,
      place: opened.place || invalid.place,
      relations: opened.relations,
      thread: opened.thread || invalid.thread,
    }));
  }

  function hasInvalidField(fields: readonly (keyof EventFormValues)[]): boolean {
    return fields.some((field) => form.getFieldState(field).invalid);
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, TIMELINE_ERROR_CODES.pageExceedsBook)) {
      form.setError("page", { message: tForm("errors.invalidValue"), type: "server" });
      return null;
    }
    if (isApiErrorCode(error, TIMELINE_ERROR_CODES.invalidResolvedBy)) {
      form.setError("resolvedByEventId", { message: tForm("errors.gone"), type: "server" });
      return null;
    }
    if (event === undefined && isMissingTimelineError(error)) {
      form.setError("timelineId", { message: tForm("errors.gone"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("errors.gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        const path =
          field === "pageNumber" ? "page" : EVENT_TEXT_FIELDS.find((name) => name === field);
        return path === undefined ? null : { message: tForm("errors.invalidValue"), path };
      },
    });
    return isFullyHandled ? null : tForm("errors.fallback");
  }

  function reportRejection(error: unknown) {
    setFormError(explainRejection(error));
    openInvalidSections();
  }

  function startNextEvent(values: EventFormValues) {
    const nextValues = eventFormNextInBatch(values);
    form.reset(nextValues);
    setOpenSections({
      details: nextValues.location.trim() !== "",
      place: true,
      relations: false,
      thread: false,
    });
    shouldFocusTitleRef.current = true;
  }

  function create({ intent, values }: { intent: EventSubmitIntent; values: EventFormValues }) {
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) reportRejection(error);
        else toast.error(tToast("createError"));
      },
      onSaved: ({ isMounted }) => {
        toast.success(tToast("created"));
        if (!isMounted) return;
        if (intent === "another") startNextEvent(values);
        else onDone();
      },
      refreshVerified: null,
      verify: null,
      write: () => createEvent.mutateAsync({ bookId, input: eventFormValuesToInput(values) }),
    });
  }

  function update({ eventId, values }: { eventId: string; values: EventFormValues }) {
    const patch = eventFormPatch({ baseline, current: values });
    if (patch === null) return;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) reportRejection(error);
        else toast.error(tToast("updateError"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(tToast("updated"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setLaterInput(true);
      },
      readInput: () => form.getValues(),
      refreshVerified: () => refreshAfterTimelineEventUpdate(queryClient, { bookId }),
      verify: async () =>
        isPatchSaved({ patch, record: await readTimelineEvent({ eventId, projection: null }) }),
      write: () => updateEvent.mutateAsync({ bookId, eventId, input: patch }),
    });
  }

  function submitForm(intent: EventSubmitIntent) {
    if (outcome.isUnresolved) return;
    if (pendingRelation !== null) {
      flushSync(() => {
        setRelationDraft({ ...pendingRelation, isRejected: true });
        setOpenSections((opened) => ({ ...opened, relations: true }));
      });
      relationAddRef.current?.focus();
      return;
    }
    void form.handleSubmit((values) => {
      setFormError(null);
      setLaterInput(false);
      if (event === undefined) create({ intent, values });
      else update({ eventId: event.id, values });
    }, openInvalidSections)();
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={() => submitForm("close")} ref={formRef}>
      <FormDialogBody>
        <FormSectionCard
          headingLevel={3}
          icon="info"
          subtitle={t("sections.basics.subtitle")}
          title={t("sections.basics.title")}
        >
          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor="event-title" requirement="required">
              {t("titleLabel")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.title ? "event-title-error" : undefined}
              aria-invalid={errors.title !== undefined}
              aria-required
              autoComplete="off"
              className="h-10"
              id="event-title"
              maxLength={TIMELINE_EVENT_INPUT_LIMITS.titleMax}
              placeholder={t("titlePlaceholder")}
              {...register("title")}
            />
            <FieldError error={errors.title} id="event-title-error" />
          </div>

          <FieldWithCounter
            count={summary.length}
            error={errors.summary}
            id="event-summary"
            label={t("summaryLabel")}
            max={TIMELINE_EVENT_INPUT_LIMITS.summaryMax}
          >
            <Textarea
              aria-describedby={
                errors.summary
                  ? "event-summary-error event-summary-counter"
                  : "event-summary-counter"
              }
              aria-invalid={errors.summary !== undefined}
              className="min-h-16"
              id="event-summary"
              maxLength={TIMELINE_EVENT_INPUT_LIMITS.summaryMax}
              placeholder={t("summaryPlaceholder")}
              rows={3}
              {...register("summary")}
            />
          </FieldWithCounter>

          {isEdit ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">{t("timelineLabel")}</span>
              <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-field px-3 py-2 text-sm text-foreground">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={markerStyle(event.timelineColorKey)}
                />
                {lineLabel.ofEvent(event)}
              </span>
              <p className="text-xs text-muted-foreground">{t("timelineEditHint")}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-timeline">{t("timelineLabel")}</Label>
              <Controller
                control={control}
                name="timelineId"
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                    <SelectTrigger
                      aria-describedby={
                        errors.timelineId ? EVENT_FORM_IDS.timelineError : undefined
                      }
                      aria-invalid={errors.timelineId !== undefined}
                      className="h-10 w-full data-[size=default]:h-10"
                      id="event-timeline"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {timelines.map((timeline) => (
                        <SelectItem key={timeline.id} value={timeline.id}>
                          <span
                            aria-hidden
                            className="size-2 rounded-full"
                            style={markerStyle(timeline.colorKey)}
                          />
                          {lineLabel.ofLine(timeline)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError error={errors.timelineId} id={EVENT_FORM_IDS.timelineError} />
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="event-type">{t("eventTypeLabel")}</Label>
            <Controller
              control={control}
              name="eventType"
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger className="h-10 w-full data-[size=default]:h-10" id="event-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMELINE_EVENT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        <UiIcon name={eventTypeMeta(type).icon} size={14} />
                        {tType(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-foreground">{t("importanceLabel")}</span>
            <Controller
              control={control}
              name="importance"
              render={({ field }) => (
                <ChipGroup
                  label={t("importanceLabel")}
                  mode="single"
                  onValueChange={(value) => {
                    const next = TIMELINE_IMPORTANCE_LEVELS.find((level) => level === value);
                    if (next === undefined) return;
                    field.onChange(next);
                  }}
                  options={TIMELINE_IMPORTANCE_LEVELS.map((level) => ({
                    label: tRoot(importanceMeta(level).labelKey),
                    value: level,
                  }))}
                  size="sm"
                  value={field.value}
                />
              )}
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-field/60 px-3 py-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <Label htmlFor="event-spoiler">{tRoot("spoiler.flag")}</Label>
              <p className="text-xs text-muted-foreground" id="event-spoiler-help">
                {tRoot("spoiler.help")}
              </p>
            </div>
            <Controller
              control={control}
              name="isSpoiler"
              render={({ field }) => (
                <Switch
                  aria-describedby="event-spoiler-help"
                  checked={field.value}
                  className="mt-1"
                  id="event-spoiler"
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>
        </FormSectionCard>

        <FormSectionCard
          collapse={{
            onOpenChange: () => toggleSection("place"),
            open: openSections.place,
            summary: placeSummary,
          }}
          headingLevel={3}
          icon="book"
          subtitle={t("sections.place.subtitle")}
          title={t("sections.place.title")}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
              <Label htmlFor="event-chapter">{t("chapterLabel")}</Label>
              <Controller
                control={control}
                name="chapter"
                render={({ field }) => (
                  <SuggestionCombobox
                    describedBy={errors.chapter ? "event-chapter-error" : undefined}
                    id="event-chapter"
                    invalid={errors.chapter !== undefined}
                    maxLength={TIMELINE_EVENT_INPUT_LIMITS.chapterMax}
                    onChange={field.onChange}
                    options={chaptersQuery.data ?? []}
                    placeholder={t("chapterPlaceholder")}
                    value={field.value}
                  />
                )}
              />
              <FieldError error={errors.chapter} id="event-chapter-error" />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="event-page">{t("pageLabel")}</Label>
              <Controller
                control={control}
                name="page"
                render={({ field }) => (
                  <Input
                    aria-describedby={pageDescribedBy({
                      hasError: errors.page !== undefined,
                      hasMarkerWarning: page === null,
                    })}
                    aria-invalid={errors.page !== undefined}
                    autoComplete="off"
                    className="h-10"
                    id="event-page"
                    inputMode="numeric"
                    min={1}
                    onChange={(changeEvent) =>
                      field.onChange(
                        changeEvent.target.value === "" ? null : Number(changeEvent.target.value),
                      )
                    }
                    onKeyDown={blockNegativeNumberKeys}
                    onPaste={blockNegativeNumberPaste}
                    placeholder={t("pagePlaceholder")}
                    step={1}
                    type="number"
                    value={field.value ?? ""}
                  />
                )}
              />
              <FieldError error={errors.page} id="event-page-error" />
            </div>
          </div>

          {page === null ? (
            <div
              className="flex gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
              id={EVENT_FORM_IDS.markerWarning}
            >
              <UiIcon aria-hidden className="mt-0.5 shrink-0 text-icon" name="info" size={14} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-xs font-medium text-foreground">{t("markerWarning")}</p>
                <p className="text-xs text-muted-foreground">{t("markerConsequence")}</p>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="event-story-time">{t("storyTimeLabel")}</Label>
            <Input
              aria-describedby={errors.storyTime ? "event-story-time-error" : undefined}
              aria-invalid={errors.storyTime !== undefined}
              autoComplete="off"
              className="h-10"
              id="event-story-time"
              maxLength={TIMELINE_EVENT_INPUT_LIMITS.storyTimeMax}
              placeholder={t("storyTimePlaceholder")}
              {...register("storyTime")}
            />
            <FieldError error={errors.storyTime} id="event-story-time-error" />
          </div>
        </FormSectionCard>

        <FormSectionCard
          collapse={{
            onOpenChange: () => toggleSection("details"),
            open: openSections.details,
            summary: detailsSummary,
          }}
          headingLevel={3}
          icon="file-text"
          subtitle={t("sections.details.subtitle")}
          title={t("sections.details.title")}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="event-location">{t("locationLabel")}</Label>
            <Controller
              control={control}
              name="location"
              render={({ field }) => (
                <SuggestionCombobox
                  describedBy={errors.location ? "event-location-error" : undefined}
                  id="event-location"
                  invalid={errors.location !== undefined}
                  maxLength={TIMELINE_EVENT_INPUT_LIMITS.locationMax}
                  onChange={field.onChange}
                  options={locationsQuery.data ?? []}
                  placeholder={t("locationPlaceholder")}
                  value={field.value}
                />
              )}
            />
            <FieldError error={errors.location} id="event-location-error" />
          </div>

          <FieldWithCounter
            count={description.length}
            error={errors.description}
            id="event-description"
            label={t("descriptionLabel")}
            max={TIMELINE_EVENT_INPUT_LIMITS.descriptionMax}
          >
            <Textarea
              aria-describedby={
                errors.description
                  ? "event-description-error event-description-counter"
                  : "event-description-counter"
              }
              aria-invalid={errors.description !== undefined}
              className="min-h-28"
              id="event-description"
              maxLength={TIMELINE_EVENT_INPUT_LIMITS.descriptionMax}
              placeholder={t("descriptionPlaceholder")}
              rows={5}
              {...register("description")}
            />
          </FieldWithCounter>

          <FieldWithCounter
            count={personalNote.length}
            error={errors.personalNote}
            id="event-personal-note"
            label={t("personalNoteLabel")}
            max={TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax}
          >
            <Textarea
              aria-describedby={
                errors.personalNote
                  ? "event-personal-note-error event-personal-note-counter"
                  : "event-personal-note-counter"
              }
              aria-invalid={errors.personalNote !== undefined}
              className="min-h-20"
              id="event-personal-note"
              maxLength={TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax}
              placeholder={t("personalNotePlaceholder")}
              rows={4}
              {...register("personalNote")}
            />
          </FieldWithCounter>
        </FormSectionCard>

        <FormSectionCard
          collapse={{
            onOpenChange: () => toggleSection("thread"),
            open: openSections.thread,
            summary: threadSummary,
          }}
          headingLevel={3}
          icon="help-circle"
          subtitle={t("sections.thread.subtitle")}
          title={t("sections.thread.title")}
        >
          <Controller
            control={control}
            name="threadStatus"
            render={({ field }) => (
              <ChipGroup
                label={t("sections.thread.title")}
                mode="single"
                onValueChange={(value) => {
                  const next = value === "open" || value === "resolved" ? value : null;
                  field.onChange(next);
                  if (next !== "resolved") {
                    setValue("resolvedByEventId", null, { shouldDirty: true });
                  }
                }}
                options={THREAD_CHIP_VALUES.map((chip) => ({
                  label: t(`threadChip.${chip}`),
                  value: chip,
                }))}
                size="sm"
                value={field.value ?? "none"}
              />
            )}
          />

          {threadStatus === "resolved" ? (
            <div aria-invalid={errors.resolvedByEventId !== undefined}>
              <div
                aria-describedby={
                  errors.resolvedByEventId ? EVENT_FORM_IDS.resolvedByError : undefined
                }
                aria-labelledby={EVENT_FORM_IDS.resolvedByLabel}
                className="flex flex-col gap-2"
                role="group"
              >
                <span
                  className="text-sm font-medium text-foreground"
                  id={EVENT_FORM_IDS.resolvedByLabel}
                >
                  {tRoot("thread.resolvedBy")}
                </span>
                <Controller
                  control={control}
                  name="resolvedByEventId"
                  render={({ field }) => (
                    <ResolvedByField
                      bookId={bookId}
                      guard={editorGuard}
                      initialPreview={detailQuery.data?.resolvedBy ?? null}
                      labelledBy={EVENT_FORM_IDS.resolvedByLabel}
                      onChange={field.onChange}
                      selfEventId={event?.id ?? null}
                      value={field.value}
                    />
                  )}
                />
                <FieldError error={errors.resolvedByEventId} id={EVENT_FORM_IDS.resolvedByError} />
              </div>
            </div>
          ) : null}
        </FormSectionCard>

        {isEdit ? (
          <FormSectionCard
            collapse={{
              onOpenChange: () => toggleSection("relations"),
              open: openSections.relations,
            }}
            headingLevel={3}
            icon="link"
            subtitle={t("sections.relations.subtitle")}
            title={t("sections.relations.title")}
          >
            <EventRelationEditor
              addButtonRef={relationAddRef}
              bookId={bookId}
              createRelation={createRelation}
              eventId={event.id}
              guard={editorGuard}
              isDraftRejected={pendingRelation?.isRejected ?? false}
              onRelationTypeChange={setRelationType}
              onTargetChange={(target) =>
                setRelationDraft(
                  target === null ? null : { isRejected: false, sourceEventId: event.id, target },
                )
              }
              relationType={relationType}
              target={pendingRelation?.target ?? null}
            />
          </FormSectionCard>
        ) : null}
      </FormDialogBody>

      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isUnchangedEdit || isSubmitBlocked}
        onCancel={onCancel}
        submitLabel={isEdit ? tForm("save") : t("saveEvent")}
      >
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
        {isEdit ? null : (
          <Button
            className="h-auto min-h-11 whitespace-normal sm:min-h-10 sm:self-end"
            disabled={isSubmitBlocked}
            onClick={() => submitForm("another")}
            type="button"
            variant="outline"
          >
            {t("saveAndAddAnother")}
          </Button>
        )}
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function FieldWithCounter({
  children,
  count,
  error,
  id,
  label,
  max,
}: {
  children: ReactNode;
  count: number;
  error?: RhfFieldError;
  id: string;
  label: string;
  max: number;
}) {
  const t = useTranslations("timeline.form");

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      <div className="flex items-center justify-between gap-2">
        <FieldError error={error} id={`${id}-error`} />
        <span className="ml-auto text-xs text-muted-foreground tabular-nums" id={`${id}-counter`}>
          {t("charCounter", { count, max })}
        </span>
      </div>
    </div>
  );
}

function isMissingTimelineError(error: unknown): boolean {
  return (
    isApiErrorCode(error, TIMELINE_ERROR_CODES.invalidTargetTimeline) ||
    isApiErrorCode(error, TIMELINE_ERROR_CODES.timelineNotFound)
  );
}

function joinSummary(parts: readonly string[]): string | undefined {
  const filled = parts.filter((part) => part !== "");
  return filled.length === 0 ? undefined : filled.join(" · ");
}

function pageDescribedBy({
  hasError,
  hasMarkerWarning,
}: {
  hasError: boolean;
  hasMarkerWarning: boolean;
}): string | undefined {
  const ids = [
    hasError ? "event-page-error" : null,
    hasMarkerWarning ? EVENT_FORM_IDS.markerWarning : null,
  ].filter((id) => id !== null);
  return ids.length === 0 ? undefined : ids.join(" ");
}
