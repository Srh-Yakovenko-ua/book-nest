"use client";

import type {
  Nullable,
  TimelineEventView,
  TimelineReadingPosition,
  TimelineRelationType,
  TimelineView,
} from "@app/shared";
import type { FormEvent, ReactNode, RefObject } from "react";
import type { FieldError as RhfFieldError } from "react-hook-form";

import { TIMELINE_EVENT_TYPES, TIMELINE_IMPORTANCE_LEVELS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { SuggestionCombobox } from "@/components/suggestion-combobox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useBookChapters } from "@/features/books/api/use-book-chapters";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";

import type { TimelineEditorGuard } from "../model/editor-target-guard";
import type { EventFormMessages, EventFormValues } from "../model/event-form-schema";

import { useCreateEventRelation } from "../api/use-create-event-relation";
import { useCreateTimelineEvent } from "../api/use-create-timeline-event";
import { useTimelineEvent } from "../api/use-timeline-event";
import { useTimelineLocations } from "../api/use-timeline-locations";
import { useUpdateTimelineEvent } from "../api/use-update-timeline-event";
import { markerStyle } from "../model/color-key";
import {
  buildEventFormSchema,
  EVENT_CHAPTER_MAX,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_PERSONAL_NOTE_MAX,
  EVENT_STORY_TIME_MAX,
  EVENT_SUMMARY_MAX,
  EVENT_TITLE_MAX,
  eventFormDefaults,
  eventFormNextInBatch,
  eventFormValuesToInput,
} from "../model/event-form-schema";
import { eventTypeMeta } from "../model/event-type-meta";
import { importanceMeta } from "../model/importance-meta";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { DEFAULT_RELATION_TYPE, EventRelationEditor } from "./event-relation-editor";
import { ResolvedByField } from "./resolved-by-field";

const THREAD_CHIP_VALUES = ["none", "open", "resolved"] as const;

const EVENT_MARKER_WARNING_ID = "event-marker-warning";

const RESOLVED_BY_LABEL_ID = "event-resolved-by-label";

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

type EventFormProps = {
  bookId: string;
  createEvent: ReturnType<typeof useCreateTimelineEvent>;
  createTimelineId: Nullable<string>;
  dirtyRef: RefObject<boolean>;
  editorGuard: TimelineEditorGuard;
  event?: TimelineEventView;
  onRequestClose: () => void;
  onSaved: () => void;
  pagesCount: Nullable<number>;
  readingPosition: Nullable<TimelineReadingPosition>;
  timelines: TimelineView[];
  updateEvent: ReturnType<typeof useUpdateTimelineEvent>;
};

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
  const tCommon = useTranslations("common");
  const tRoot = useTranslations("timeline");
  const isEdit = event !== undefined;
  const dirtyRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const createEvent = useCreateTimelineEvent();
  const updateEvent = useUpdateTimelineEvent();
  const isPending = createEvent.isPending || updateEvent.isPending;

  function requestClose() {
    if (isPending) return;
    if (dirtyRef.current) {
      setConfirmOpen(true);
      return;
    }
    onOpenChange(false);
  }

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        open={open}
      >
        <DialogContent
          className="flex h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:h-auto sm:max-h-[86vh] sm:max-w-2xl"
          closeLabel={tCommon("close")}
        >
          <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-14 sm:px-6">
            <DialogTitle>{isEdit ? tRoot("editEvent") : tRoot("newEvent")}</DialogTitle>
            <DialogDescription>
              {isEdit ? t("editDescription") : t("createDescription")}
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <EventForm
              bookId={bookId}
              createEvent={createEvent}
              createTimelineId={createTimelineId}
              dirtyRef={dirtyRef}
              editorGuard={editorGuard}
              event={event}
              onRequestClose={requestClose}
              onSaved={() => onOpenChange(false)}
              pagesCount={pagesCount}
              readingPosition={readingPosition}
              timelines={timelines}
              updateEvent={updateEvent}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog onOpenChange={setConfirmOpen} open={confirmOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dirtyCloseTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("dirtyCloseDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("dirtyCloseCancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(clickEvent) => {
                clickEvent.preventDefault();
                setConfirmOpen(false);
                onOpenChange(false);
              }}
              variant="destructive"
            >
              {t("dirtyCloseConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function EventForm({
  bookId,
  createEvent,
  createTimelineId,
  dirtyRef,
  editorGuard,
  event,
  onRequestClose,
  onSaved,
  pagesCount,
  readingPosition,
  timelines,
  updateEvent,
}: EventFormProps) {
  const t = useTranslations("timeline.form");
  const tRoot = useTranslations("timeline");
  const tErrors = useTranslations("timeline.errors");
  const tToast = useTranslations("timeline.toast");
  const tType = useTranslations("timeline.eventType");
  const lineLabel = useTimelineLineLabel();

  const isEdit = event !== undefined;
  const detailQuery = useTimelineEvent(isEdit ? event.id : null, null);

  const messages: EventFormMessages = {
    chapterTooLong: tErrors("tooLong", { max: EVENT_CHAPTER_MAX }),
    descriptionTooLong: tErrors("tooLong", { max: EVENT_DESCRIPTION_MAX }),
    locationTooLong: tErrors("tooLong", { max: EVENT_LOCATION_MAX }),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pagesCount ?? 0 }),
    pageNotPositive: tErrors("pageNotPositive"),
    personalNoteTooLong: tErrors("tooLong", { max: EVENT_PERSONAL_NOTE_MAX }),
    storyTimeTooLong: tErrors("tooLong", { max: EVENT_STORY_TIME_MAX }),
    summaryTooLong: tErrors("tooLong", { max: EVENT_SUMMARY_MAX }),
    titleEmpty: tErrors("titleEmpty"),
    titleTooLong: tErrors("tooLong", { max: EVENT_TITLE_MAX }),
  };

  const defaultValues = isEdit
    ? eventFormDefaults({ event, timelineId: event.timelineId })
    : eventFormDefaults({ readingPosition, timelineId: createTimelineId });

  const {
    control,
    formState: { errors, isDirty },
    handleSubmit,
    register,
    reset,
    setFocus,
    setValue,
  } = useForm<EventFormValues>({
    defaultValues,
    mode: "onTouched",
    resolver: zodResolver(buildEventFormSchema({ messages, pagesCount })),
  });

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(() => ({
    details:
      defaultValues.location !== "" ||
      defaultValues.description !== "" ||
      defaultValues.personalNote !== "",
    place:
      defaultValues.chapter !== "" || defaultValues.page !== null || defaultValues.storyTime !== "",
    relations: false,
    thread: defaultValues.threadStatus !== null,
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
  const hasUnsavedInput = isDirty || pendingRelation !== null;

  useEffect(() => {
    dirtyRef.current = hasUnsavedInput;
  }, [dirtyRef, hasUnsavedInput]);

  useEffect(() => {
    setFocus("title");
  }, [setFocus]);

  const [chapter, description, location, page, personalNote, storyTime, summary, threadStatus] =
    useWatch({
      control,
      name: [
        "chapter",
        "description",
        "location",
        "page",
        "personalNote",
        "storyTime",
        "summary",
        "threadStatus",
      ],
    });

  const isPending = createEvent.isPending || updateEvent.isPending;

  function toggleSection(key: SectionKey) {
    setOpenSections((current) => ({ ...current, [key]: !current[key] }));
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

  const onSubmit = handleSubmit((values, submitEvent) => {
    const input = eventFormValuesToInput(values);
    const addAnother =
      submitEvent?.nativeEvent instanceof SubmitEvent &&
      submitEvent.nativeEvent.submitter?.getAttribute("data-intent") === "again";

    if (event !== undefined) {
      updateEvent.mutate(
        { bookId, eventId: event.id, input },
        {
          onError: () => toast.error(tToast("updateError")),
          onSuccess: () => {
            toast.success(tToast("updated"));
            onSaved();
          },
        },
      );
      return;
    }

    createEvent.mutate(
      { bookId, input },
      {
        onError: () => toast.error(tToast("createError")),
        onSuccess: () => {
          toast.success(tToast("created"));
          if (addAnother) {
            const nextValues = eventFormNextInBatch(values);
            reset(nextValues);
            setOpenSections({
              details: nextValues.location.trim() !== "",
              place: true,
              relations: false,
              thread: false,
            });
            setFocus("title");
            return;
          }
          onSaved();
        },
      },
    );
  });

  function submitForm(submitEvent: FormEvent<HTMLFormElement>) {
    if (pendingRelation === null) {
      void onSubmit(submitEvent);
      return;
    }
    submitEvent.preventDefault();
    flushSync(() => {
      setRelationDraft({ ...pendingRelation, isRejected: true });
      setOpenSections((current) => ({ ...current, relations: true }));
    });
    relationAddRef.current?.focus();
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={submitForm}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4 sm:px-6">
        <FormSectionCard
          headingLevel={3}
          icon="info"
          subtitle={t("sections.basics.subtitle")}
          title={t("sections.basics.title")}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="event-title">
              {t("titleLabel")}{" "}
              <span aria-hidden className="text-destructive">
                *
              </span>
            </Label>
            <Input
              aria-describedby={errors.title ? "event-title-error" : undefined}
              aria-invalid={errors.title !== undefined}
              aria-required
              autoComplete="off"
              className="h-10"
              id="event-title"
              maxLength={EVENT_TITLE_MAX}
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
            max={EVENT_SUMMARY_MAX}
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
              maxLength={EVENT_SUMMARY_MAX}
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
                    maxLength={EVENT_CHAPTER_MAX}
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
              id={EVENT_MARKER_WARNING_ID}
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
              maxLength={EVENT_STORY_TIME_MAX}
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
                  maxLength={EVENT_LOCATION_MAX}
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
            max={EVENT_DESCRIPTION_MAX}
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
              maxLength={EVENT_DESCRIPTION_MAX}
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
            max={EVENT_PERSONAL_NOTE_MAX}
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
              maxLength={EVENT_PERSONAL_NOTE_MAX}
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
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground" id={RESOLVED_BY_LABEL_ID}>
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
                    labelledBy={RESOLVED_BY_LABEL_ID}
                    onChange={field.onChange}
                    selfEventId={event?.id ?? null}
                    value={field.value}
                  />
                )}
              />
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
      </div>

      <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-border px-5 py-4 sm:flex-row sm:justify-between sm:px-6">
        <Button disabled={isPending} onClick={onRequestClose} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
          {isEdit ? null : (
            <Button data-intent="again" disabled={isPending} type="submit" variant="outline">
              {t("saveAndAddAnother")}
            </Button>
          )}
          <Button data-intent="close" disabled={isPending} loading={isPending} type="submit">
            {isEdit ? t("saveChanges") : t("saveEvent")}
          </Button>
        </div>
      </div>
    </form>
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
    hasMarkerWarning ? EVENT_MARKER_WARNING_ID : null,
  ].filter((id) => id !== null);
  return ids.length === 0 ? undefined : ids.join(" ");
}
