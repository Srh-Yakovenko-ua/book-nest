import type { BookView } from "@app/shared";

import { noHtmlTags, ReadingStatusSchema } from "@app/shared";
import { isAfter, parseISO } from "date-fns";
import { z } from "zod";

import { ISO_DAY } from "@/lib/iso-day";

import { READING_CURRENT_PAGE_CEILING } from "./reading-progress";
import {
  activeReadingFields,
  defaultReadingPage,
  READING_FORM_LIMITS,
  readingResetPlan,
} from "./reading-status-form";

type ReadingStatusSchemaOptions = {
  book: Pick<BookView, "pagesCount" | "readingProgress" | "readingStatus">;
  messages: {
    confirmLoss: string;
    dateFuture: string;
    dateInvalid: string;
    html: string;
    impressionMax: string;
    noteMax: string;
    pageOverTotal: string;
  };
  today: string;
};

export function buildReadingStatusSchema({ book, messages, today }: ReadingStatusSchemaOptions) {
  const lastPage = book.pagesCount ?? READING_CURRENT_PAGE_CEILING;

  return z
    .object({
      confirmLoss: z.boolean(),
      currentPage: z.number().int().min(0),
      date: z.string(),
      impression: z.string(),
      note: z.string(),
      rating: z.literal(0).or(z.number().min(0.5).max(READING_FORM_LIMITS.rating).multipleOf(0.5)),
      resetPage: z.boolean(),
      status: ReadingStatusSchema,
    })
    .superRefine((values, context) => {
      const { status } = values;
      const active = activeReadingFields({ book, status });
      const losses = readingResetPlan({ progress: book.readingProgress, status })?.losses ?? [];
      const isPageEdited = values.currentPage !== defaultReadingPage({ book, status });
      const report = (path: keyof typeof values, message: string) =>
        context.addIssue({ code: "custom", message, path: [path] });

      if (active.currentPage && isPageEdited && values.currentPage > lastPage) {
        report("currentPage", messages.pageOverTotal);
      }
      if (active.date && !ISO_DAY.pattern.test(values.date)) report("date", messages.dateInvalid);
      if (active.date && isAfter(parseISO(values.date), parseISO(today))) {
        report("date", messages.dateFuture);
      }
      if (active.impression && !noHtmlTags(values.impression)) {
        report("impression", messages.html);
      }
      if (active.impression && values.impression.length > READING_FORM_LIMITS.impression) {
        report("impression", messages.impressionMax);
      }
      if (active.note && !noHtmlTags(values.note)) report("note", messages.html);
      if (active.note && values.note.length > READING_FORM_LIMITS.note) {
        report("note", messages.noteMax);
      }
      if (losses.length > 0 && !values.confirmLoss) report("confirmLoss", messages.confirmLoss);
    });
}
