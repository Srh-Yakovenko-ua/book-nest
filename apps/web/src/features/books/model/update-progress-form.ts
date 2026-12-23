import type {
  BookView,
  ChangeReadingStatusInput,
  Nullable,
  UpdateReadingProgressInput,
} from "@app/shared";

import { noHtmlTags } from "@app/shared";
import { isAfter, parseISO } from "date-fns";
import { z } from "zod";

import { ISO_DAY } from "@/lib/iso-day";

import { READING_CURRENT_PAGE_CEILING } from "./reading-progress";
import {
  buildReadingStatusPayload,
  editedReadingReview,
  isReadingStatusSaved,
  READING_FORM_LIMITS,
  readingValuesFor,
} from "./reading-status-form";

export type OpenedProgress = { book: BookView; date: Nullable<string> };

export type ProgressWrite =
  | { kind: "finish"; payload: ChangeReadingStatusInput }
  | { kind: "update"; payload: UpdateReadingProgressInput };

export type UpdateProgressValues = {
  currentPage: number;
  impression: string;
  markAsFinished: boolean;
  rating: number;
  updateDate: string;
};

type UpdateProgressSchemaOptions = {
  messages: {
    dateFuture: string;
    dateInvalid: string;
    html: string;
    impressionMax: string;
    pageBelowSaved: string;
    pageOverTotal: string;
  };
  pagesCount: Nullable<number>;
  savedPage: number;
  today: string;
};

export function buildUpdateProgressSchema({
  messages,
  pagesCount,
  savedPage,
  today,
}: UpdateProgressSchemaOptions) {
  return z
    .object({
      currentPage: z.number().int().min(0),
      impression: z.string(),
      markAsFinished: z.boolean(),
      rating: z.literal(0).or(z.number().min(0.5).max(READING_FORM_LIMITS.rating).multipleOf(0.5)),
      updateDate: z.string(),
    })
    .superRefine((values, context) => {
      const { currentPage, impression, markAsFinished, updateDate } = values;
      const report = (path: keyof typeof values, message: string) =>
        context.addIssue({ code: "custom", message, path: [path] });

      if (!markAsFinished && currentPage > (pagesCount ?? READING_CURRENT_PAGE_CEILING)) {
        report("currentPage", messages.pageOverTotal);
      }
      if (!markAsFinished && currentPage < savedPage) {
        report("currentPage", messages.pageBelowSaved);
      }
      if (markAsFinished && !noHtmlTags(impression)) report("impression", messages.html);
      if (markAsFinished && impression.length > READING_FORM_LIMITS.impression) {
        report("impression", messages.impressionMax);
      }
      if (!ISO_DAY.pattern.test(updateDate)) report("updateDate", messages.dateInvalid);
      if (isAfter(parseISO(updateDate), parseISO(today))) {
        report("updateDate", messages.dateFuture);
      }
    });
}

export function isProgressDraftDirty({
  opened,
  today,
  values,
}: {
  opened: OpenedProgress;
  today: string;
  values: UpdateProgressValues;
}): boolean {
  const { book, date } = opened;
  const edited = editedReadingReview({ book, values });
  const isFinishToggled = values.markAsFinished !== (book.readingStatus === "finished");
  return (
    isFinishToggled ||
    edited.impression ||
    edited.rating ||
    (!values.markAsFinished && values.currentPage !== savedProgressPage(book)) ||
    values.updateDate !== (date ?? today)
  );
}

export function isProgressSaved({
  book,
  write,
}: {
  book: BookView;
  write: ProgressWrite;
}): boolean {
  if (write.kind === "finish") return isReadingStatusSaved({ book, payload: write.payload });
  return (
    book.readingProgress?.currentPage === write.payload.currentPage &&
    book.readingProgress.lastProgressUpdateAt === write.payload.updateDate
  );
}

export function progressWriteOf({
  book,
  values,
}: {
  book: BookView;
  values: UpdateProgressValues;
}): ProgressWrite {
  const { currentPage, impression, markAsFinished, rating, updateDate } = values;
  if (markAsFinished) {
    const finished = readingValuesFor({ book, status: "finished", today: updateDate });
    return {
      kind: "finish",
      payload: buildReadingStatusPayload({
        book,
        values: { ...finished, date: updateDate, impression, rating },
      }),
    };
  }
  return {
    kind: "update",
    payload: {
      currentPage,
      ...(book.pagesCount === null ? {} : { markAsFinished }),
      updateDate,
    },
  };
}

export function savedProgressPage(book: BookView): number {
  return book.readingProgress?.currentPage ?? 0;
}
