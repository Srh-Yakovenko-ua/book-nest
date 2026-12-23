import type {
  BookView,
  ChangeReadingStatusInput,
  Nullable,
  ReadingLossField,
  ReadingProgressView,
  ReadingStatus,
} from "@app/shared";

import {
  isClosedReadingStatus,
  isInProgressReadingStatus,
  ReadingImpressionSchema,
  ReadingLossFieldSchema,
  ReadingNoteSchema,
} from "@app/shared";

import { emptyToNull } from "@/lib/empty-to-null";

import type { ReadingFormIntent } from "./book-reading-action";

import { isUnreadReadingStatus } from "./book-reading-action";

export type ReadingStatusFormValues = {
  confirmLoss: boolean;
  currentPage: number;
  date: string;
  impression: string;
  note: string;
  rating: number;
  resetPage: boolean;
  status: ReadingStatus;
};

export const READING_FORM_LIMITS = {
  impression: 5000,
  note: 300,
  rating: 10,
} as const;

const READING_TEXT_SCHEMAS = {
  impression: ReadingImpressionSchema,
  note: ReadingNoteSchema,
} as const;

export type ReadingStatusChoice = "any" | "fixed" | "resumeMode" | "returnMode";

export type ReadingStatusFields = {
  currentPage: boolean;
  date: boolean;
  impression: boolean;
  note: boolean;
  rating: boolean;
  reason: boolean;
};

type ActiveReadingFields = Record<EditableReadingField, boolean>;

const CLEARED_ON_RESET_FIELDS = [
  "startedAt",
  "finishedAt",
  "pausedAt",
  "abandonedAt",
  "rating",
  "impression",
  "note",
] as const satisfies readonly (keyof ReadingProgressView)[];

export type ReadingResetPlan = {
  clearedFields: readonly ClearedOnResetField[];
  losses: readonly ReadingLossField[];
  savedPage: Nullable<number>;
};

type ClearedOnResetField = (typeof CLEARED_ON_RESET_FIELDS)[number];

type EditableReadingField = "currentPage" | "date" | "impression" | "note" | "rating" | "resetPage";

type EditedReadingValues = Omit<ReadingStatusFormValues, "confirmLoss">;

type FormBook = Pick<BookView, "readingProgress" | "readingStatus">;

const STATUS_CHOICE = {
  editStatus: "any",
  finish: "fixed",
  pause: "fixed",
  reread: "fixed",
  resume: "resumeMode",
  return: "returnMode",
  start: "fixed",
} as const satisfies Record<ReadingFormIntent, ReadingStatusChoice>;

export function activeReadingFields({
  book,
  status,
}: {
  book: FormBook;
  status: ReadingStatus;
}): ActiveReadingFields {
  const { reason, ...fields } = readingFieldsFor({ current: book.readingStatus, status });
  const resetPlan = readingResetPlan({ progress: book.readingProgress, status });
  return {
    ...fields,
    note: fields.note || reason,
    resetPage: (resetPlan?.savedPage ?? null) !== null,
  };
}

export function buildReadingStatusPayload({
  book,
  values,
}: {
  book: FormBook;
  values: ReadingStatusFormValues;
}): ChangeReadingStatusInput {
  const { status } = values;
  const active = activeReadingFields({ book, status });
  const edited = editedReadingFields({ book, values });
  const payload: ChangeReadingStatusInput = { status };
  const note = canonicalText({ field: "note", value: values.note });
  if (active.date) payload.date = values.date;
  if (active.currentPage && edited.currentPage) payload.currentPage = values.currentPage;
  if (active.note && (note !== null || edited.note)) payload.note = note;
  if (active.rating && edited.rating) payload.rating = values.rating > 0 ? values.rating : null;
  if (active.impression && edited.impression) {
    payload.impression = canonicalText({ field: "impression", value: values.impression });
  }
  if (active.resetPage && edited.resetPage) payload.resetProgress = true;
  const losses = readingResetPlan({ progress: book.readingProgress, status })?.losses ?? [];
  if (losses.length > 0) payload.confirmedLosses = [...losses];
  return payload;
}

export function defaultReadingDate({
  book,
  status,
  today,
}: {
  book: FormBook;
  status: ReadingStatus;
  today: string;
}): string {
  if (status !== book.readingStatus) return today;
  return savedStatusDate({ progress: book.readingProgress, status }) ?? today;
}

export function defaultReadingPage({
  book,
  status,
}: {
  book: FormBook;
  status: ReadingStatus;
}): number {
  if (status === "rereading" && isClosedReadingStatus(book.readingStatus)) return 0;
  return savedReadingPage(book.readingProgress) ?? 0;
}

export function editedReadingReview({
  book,
  values,
}: {
  book: Pick<BookView, "readingProgress">;
  values: Pick<ReadingStatusFormValues, "impression" | "rating">;
}): { impression: boolean; rating: boolean } {
  const progress = book.readingProgress;
  return {
    impression:
      canonicalText({ field: "impression", value: values.impression }) !==
      canonicalText({ field: "impression", value: progress?.impression ?? "" }),
    rating: values.rating !== (progress?.rating ?? 0),
  };
}

export function hasReadingStatusChanges({
  book,
  today,
  values,
}: {
  book: FormBook;
  today: string;
  values: EditedReadingValues;
}): boolean {
  return values.status !== book.readingStatus || hasActiveReadingEdits({ book, today, values });
}

export function initialReadingStatusValues({
  book,
  intent,
  today,
}: {
  book: FormBook;
  intent: ReadingFormIntent;
  today: string;
}): ReadingStatusFormValues {
  const status = initialStatus({ current: book.readingStatus, intent });
  return readingValuesFor({ book, status, today });
}

export function isReadingStatusDraftDirty({
  book,
  openedStatus,
  today,
  values,
}: {
  book: FormBook;
  openedStatus: ReadingStatus;
  today: string;
  values: EditedReadingValues;
}): boolean {
  const edited = editedReadingFields({ book, values });
  return (
    values.status !== openedStatus ||
    edited.impression ||
    edited.note ||
    edited.rating ||
    hasActiveReadingEdits({ book, today, values })
  );
}

export function isReadingStatusSaved({
  book,
  payload,
}: {
  book: FormBook;
  payload: ChangeReadingStatusInput;
}): boolean {
  const { date, impression, note, rating, resetProgress, status } = payload;
  if (book.readingStatus !== status) return false;
  const progress = book.readingProgress;
  const currentPage = resetProgress === true ? null : payload.currentPage;
  const mayKeepEarlierDate = isInProgressReadingStatus(status);
  return (
    (date === undefined || mayKeepEarlierDate || savedStatusDate({ progress, status }) === date) &&
    (currentPage === undefined || (progress?.currentPage ?? null) === currentPage) &&
    (impression === undefined || (progress?.impression ?? null) === impression) &&
    (note === undefined || (progress?.note ?? null) === note) &&
    (rating === undefined || (progress?.rating ?? null) === rating)
  );
}

export function moveReadingDraft({
  after,
  before,
  draft,
}: {
  after: ReadingStatusFormValues;
  before: ReadingStatusFormValues;
  draft: ReadingStatusFormValues;
}): ReadingStatusFormValues {
  return {
    confirmLoss: false,
    currentPage: draft.currentPage === before.currentPage ? after.currentPage : draft.currentPage,
    date: draft.date === before.date ? after.date : draft.date,
    impression: draft.impression === before.impression ? after.impression : draft.impression,
    note: draft.note === before.note ? after.note : draft.note,
    rating: draft.rating === before.rating ? after.rating : draft.rating,
    resetPage: draft.resetPage,
    status: after.status,
  };
}

export function readingFieldsFor({
  current,
  status,
}: {
  current: ReadingStatus;
  status: ReadingStatus;
}): ReadingStatusFields {
  const fields = statusFields(status);
  if (status === current && isInProgressReadingStatus(status)) return { ...fields, date: false };
  return fields;
}

export function readingResetPlan({
  progress,
  status,
}: {
  progress: Nullable<ReadingProgressView>;
  status: ReadingStatus;
}): Nullable<ReadingResetPlan> {
  if (!isUnreadReadingStatus(status)) return null;
  if (progress === null) return { clearedFields: [], losses: [], savedPage: null };
  return {
    clearedFields: CLEARED_ON_RESET_FIELDS.filter((field) => progress[field] !== null),
    losses: ReadingLossFieldSchema.options.filter((field) => progress[field] !== null),
    savedPage: savedReadingPage(progress),
  };
}

export function readingStatusChoice(intent: ReadingFormIntent): ReadingStatusChoice {
  return STATUS_CHOICE[intent];
}

export function readingValuesFor({
  book,
  status,
  today,
}: {
  book: FormBook;
  status: ReadingStatus;
  today: string;
}): ReadingStatusFormValues {
  return {
    confirmLoss: false,
    currentPage: defaultReadingPage({ book, status }),
    date: defaultReadingDate({ book, status, today }),
    impression: book.readingProgress?.impression ?? "",
    note: defaultReadingNote({ book, status }),
    rating: book.readingProgress?.rating ?? 0,
    resetPage: false,
    status,
  };
}

export function savedReadingPage(progress: Nullable<ReadingProgressView>): Nullable<number> {
  const page = progress?.currentPage ?? null;
  return page !== null && page > 0 ? page : null;
}

function canonicalText({
  field,
  value,
}: {
  field: keyof typeof READING_TEXT_SCHEMAS;
  value: string;
}): Nullable<string> {
  const parsed = READING_TEXT_SCHEMAS[field].safeParse(value);
  return emptyToNull(parsed.success ? parsed.data : value);
}

function defaultReadingNote({ book, status }: { book: FormBook; status: ReadingStatus }): string {
  if (status !== book.readingStatus) return "";
  if (status !== "paused" && status !== "dnf") return "";
  return book.readingProgress?.note ?? "";
}

function editedReadingFields({
  book,
  values,
}: {
  book: FormBook;
  values: EditedReadingValues;
}): Record<Exclude<EditableReadingField, "date">, boolean> {
  const { status } = values;
  return {
    ...editedReadingReview({ book, values }),
    currentPage: values.currentPage !== defaultReadingPage({ book, status }),
    note:
      canonicalText({ field: "note", value: values.note }) !==
      canonicalText({ field: "note", value: defaultReadingNote({ book, status }) }),
    resetPage: values.resetPage,
  };
}

function hasActiveReadingEdits({
  book,
  today,
  values,
}: {
  book: FormBook;
  today: string;
  values: EditedReadingValues;
}): boolean {
  const { status } = values;
  const active = activeReadingFields({ book, status });
  const edited = editedReadingFields({ book, values });
  return (
    (active.currentPage && edited.currentPage) ||
    (active.date && values.date !== defaultReadingDate({ book, status, today })) ||
    (active.impression && edited.impression) ||
    (active.note && edited.note) ||
    (active.rating && edited.rating) ||
    (active.resetPage && edited.resetPage)
  );
}

function initialStatus({
  current,
  intent,
}: {
  current: ReadingStatus;
  intent: ReadingFormIntent;
}): ReadingStatus {
  switch (intent) {
    case "editStatus":
    case "resume":
      return current;
    case "finish":
      return "finished";
    case "pause":
      return "paused";
    case "reread":
      return "rereading";
    case "return":
    case "start":
      return "reading";
  }
}

function savedStatusDate({
  progress,
  status,
}: {
  progress: Nullable<ReadingProgressView>;
  status: ReadingStatus;
}): Nullable<string> {
  if (progress === null) return null;
  switch (status) {
    case "dnf":
      return progress.abandonedAt;
    case "finished":
      return progress.finishedAt;
    case "not_started":
    case "want_to_read":
      return null;
    case "paused":
      return progress.pausedAt;
    case "reading":
    case "rereading":
      return progress.startedAt;
  }
}

function statusFields(status: ReadingStatus): ReadingStatusFields {
  const none: ReadingStatusFields = {
    currentPage: false,
    date: false,
    impression: false,
    note: false,
    rating: false,
    reason: false,
  };
  switch (status) {
    case "dnf":
      return { ...none, currentPage: true, date: true, reason: true };
    case "finished":
      return { ...none, date: true, impression: true, rating: true };
    case "not_started":
    case "want_to_read":
      return none;
    case "paused":
      return { ...none, currentPage: true, date: true, note: true };
    case "reading":
    case "rereading":
      return { ...none, currentPage: true, date: true };
  }
}
