import type {
  CreateTimelineEventInput,
  Nullable,
  TimelineEventView,
  TimelineReadingPosition,
  UpdateTimelineEventInput,
} from "@app/shared";

import {
  TIMELINE_EVENT_INPUT_LIMITS,
  TIMELINE_EVENT_PAGE_MAX,
  TimelineEventTypeSchema,
  TimelineImportanceSchema,
  TimelineThreadStatusSchema,
} from "@app/shared";
import { z } from "zod";

import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { emptyToNull } from "@/lib/empty-to-null";

export type EventFormMessages = {
  chapterTooLong: string;
  descriptionTooLong: string;
  locationTooLong: string;
  pageExceedsBook: string;
  pageNotPositive: string;
  pageNotWhole: string;
  personalNoteTooLong: string;
  storyTimeTooLong: string;
  summaryTooLong: string;
  titleEmpty: string;
  titleTooLong: string;
};

export type EventFormValues = z.infer<ReturnType<typeof buildEventFormSchema>>;

type BuildEventFormSchemaOptions = {
  messages: EventFormMessages;
  pagesCount: Nullable<number>;
  savedPage?: Nullable<number>;
};

type EventFormDefaultsOptions = {
  event?: TimelineEventView;
  readingPosition?: Nullable<TimelineReadingPosition>;
  timelineId: Nullable<string>;
};

export function buildEventFormSchema({
  messages,
  pagesCount,
  savedPage = null,
}: BuildEventFormSchemaOptions) {
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: TIMELINE_EVENT_PAGE_MAX });
  const pageMessage =
    pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageNotPositive;

  return z.object({
    chapter: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.chapterMax, { error: messages.chapterTooLong }),
    description: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.descriptionMax, { error: messages.descriptionTooLong }),
    eventType: TimelineEventTypeSchema,
    importance: TimelineImportanceSchema,
    isSpoiler: z.boolean(),
    location: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.locationMax, { error: messages.locationTooLong }),
    page: z
      .number()
      .int({ error: messages.pageNotWhole })
      .positive({ error: messages.pageNotPositive })
      .refine((page) => page <= pageCeiling.max || page === savedPage, { error: pageMessage })
      .nullable(),
    personalNote: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax, { error: messages.personalNoteTooLong }),
    resolvedByEventId: z.string().nullable(),
    storyTime: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.storyTimeMax, { error: messages.storyTimeTooLong }),
    summary: z
      .string()
      .trim()
      .max(TIMELINE_EVENT_INPUT_LIMITS.summaryMax, { error: messages.summaryTooLong }),
    threadStatus: TimelineThreadStatusSchema.nullable(),
    timelineId: z.string().nullable(),
    title: z
      .string()
      .trim()
      .min(1, { error: messages.titleEmpty })
      .max(TIMELINE_EVENT_INPUT_LIMITS.titleMax, { error: messages.titleTooLong }),
  });
}

export function eventFormDefaults({
  event,
  readingPosition,
  timelineId,
}: EventFormDefaultsOptions): EventFormValues {
  if (event !== undefined) {
    return {
      chapter: event.chapter ?? "",
      description: event.description ?? "",
      eventType: event.eventType,
      importance: event.importance,
      isSpoiler: event.isSpoiler,
      location: event.location ?? "",
      page: event.pageNumber ?? null,
      personalNote: event.personalNote ?? "",
      resolvedByEventId: event.resolvedByEventId,
      storyTime: event.storyTime ?? "",
      summary: event.summary ?? "",
      threadStatus: event.threadStatus,
      timelineId: event.timelineId,
      title: event.title,
    };
  }

  const suggestedPage =
    readingPosition?.positionKnown === true ? (readingPosition.currentPage ?? null) : null;

  return {
    chapter: "",
    description: "",
    eventType: "main",
    importance: "medium",
    isSpoiler: false,
    location: "",
    page: suggestedPage,
    personalNote: "",
    resolvedByEventId: null,
    storyTime: "",
    summary: "",
    threadStatus: null,
    timelineId,
    title: "",
  };
}

export function eventFormNextInBatch(values: EventFormValues): EventFormValues {
  return {
    ...eventFormDefaults({ timelineId: values.timelineId }),
    chapter: values.chapter,
    location: values.location,
    page: values.page,
    storyTime: values.storyTime,
  };
}

export function eventFormPatch({
  baseline,
  current,
}: {
  baseline: EventFormValues;
  current: EventFormValues;
}): Nullable<UpdateTimelineEventInput> {
  const saved = eventFormValuesToInput(baseline);
  const next = eventFormValuesToInput(current);
  const patch: UpdateTimelineEventInput = {
    ...(next.chapter === saved.chapter ? {} : { chapter: next.chapter }),
    ...(next.description === saved.description ? {} : { description: next.description }),
    ...(next.eventType === saved.eventType ? {} : { eventType: next.eventType }),
    ...(next.importance === saved.importance ? {} : { importance: next.importance }),
    ...(next.isSpoiler === saved.isSpoiler ? {} : { isSpoiler: next.isSpoiler }),
    ...(next.location === saved.location ? {} : { location: next.location }),
    ...(next.pageNumber === saved.pageNumber ? {} : { pageNumber: next.pageNumber }),
    ...(next.personalNote === saved.personalNote ? {} : { personalNote: next.personalNote }),
    ...(next.resolvedByEventId === saved.resolvedByEventId
      ? {}
      : { resolvedByEventId: next.resolvedByEventId }),
    ...(next.storyTime === saved.storyTime ? {} : { storyTime: next.storyTime }),
    ...(next.summary === saved.summary ? {} : { summary: next.summary }),
    ...(next.threadStatus === saved.threadStatus ? {} : { threadStatus: next.threadStatus }),
    ...(next.title === saved.title ? {} : { title: next.title }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function eventFormValuesToInput(values: EventFormValues): CreateTimelineEventInput {
  return {
    chapter: emptyToNull(values.chapter),
    description: emptyToNull(values.description),
    eventType: values.eventType,
    importance: values.importance,
    isSpoiler: values.isSpoiler,
    location: emptyToNull(values.location),
    pageNumber: values.page,
    personalNote: emptyToNull(values.personalNote),
    resolvedByEventId: values.threadStatus === "resolved" ? values.resolvedByEventId : null,
    storyTime: emptyToNull(values.storyTime),
    summary: emptyToNull(values.summary),
    threadStatus: values.threadStatus,
    timelineId: values.timelineId ?? undefined,
    title: values.title.trim(),
  };
}
