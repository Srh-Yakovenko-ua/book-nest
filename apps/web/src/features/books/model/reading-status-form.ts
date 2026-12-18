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
  ReadingLossFieldSchema,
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

export type ReadingStatusChoice = "any" | "fixed" | "resumeMode" | "returnMode";

export type ReadingStatusFields = {
  currentPage: boolean;
  date: boolean;
  impression: boolean;
  note: boolean;
  rating: boolean;
  reason: boolean;
};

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

export function buildReadingStatusPayload({
  book,
  values,
}: {
  book: FormBook;
  values: ReadingStatusFormValues;
}): ChangeReadingStatusInput {
  const progress = book.readingProgress;
  const fields = readingFieldsFor({ current: book.readingStatus, status: values.status });
  const payload: ChangeReadingStatusInput = { status: values.status };
  const note = emptyToNull(values.note);
  if (fields.date) payload.date = values.date;
  if (fields.currentPage && values.currentPage > 0) payload.currentPage = values.currentPage;
  if ((fields.note || fields.reason) && note !== null) payload.note = note;
  if (fields.rating) {
    const rating = values.rating > 0 ? values.rating : null;
    if (rating !== null || (progress?.rating ?? null) !== null) payload.rating = rating;
  }
  if (fields.impression) {
    const impression = emptyToNull(values.impression);
    if (impression !== null || (progress?.impression ?? null) !== null) {
      payload.impression = impression;
    }
  }
  const plan = readingResetPlan({ progress, status: values.status });
  if (plan === null) return payload;
  if (plan.savedPage !== null && values.resetPage) payload.resetProgress = true;
  if (plan.losses.length > 0) payload.confirmedLosses = [...plan.losses];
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

export function defaultReadingNote({
  book,
  status,
}: {
  book: FormBook;
  status: ReadingStatus;
}): string {
  if (status !== book.readingStatus) return "";
  if (status !== "paused" && status !== "dnf") return "";
  return book.readingProgress?.note ?? "";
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

export function hasReadingStatusChanges({
  book,
  today,
  values,
}: {
  book: FormBook;
  today: string;
  values: Omit<ReadingStatusFormValues, "confirmLoss">;
}): boolean {
  const progress = book.readingProgress;
  const fields = readingFieldsFor({ current: book.readingStatus, status: values.status });
  return (
    values.status !== book.readingStatus ||
    (fields.date && values.date !== defaultReadingDate({ book, status: values.status, today })) ||
    values.note !== defaultReadingNote({ book, status: values.status }) ||
    values.currentPage !== defaultReadingPage({ book, status: values.status }) ||
    values.rating !== (progress?.rating ?? 0) ||
    values.impression !== (progress?.impression ?? "") ||
    values.resetPage
  );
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
  const progress = book.readingProgress;
  return {
    confirmLoss: false,
    currentPage: defaultReadingPage({ book, status }),
    date: defaultReadingDate({ book, status, today }),
    impression: progress?.impression ?? "",
    note: defaultReadingNote({ book, status }),
    rating: progress?.rating ?? 0,
    resetPage: false,
    status,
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

export function savedReadingPage(progress: Nullable<ReadingProgressView>): Nullable<number> {
  const page = progress?.currentPage ?? null;
  return page !== null && page > 0 ? page : null;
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
