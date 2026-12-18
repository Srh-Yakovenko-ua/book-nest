import type { Nullable, ReadingProgressView } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { isAfter, parseISO } from "date-fns";
import { z } from "zod";

import { ISO_DAY } from "@/lib/iso-day";

import { READING_CURRENT_PAGE_CEILING } from "./reading-progress";
import { READING_FORM_LIMITS, readingResetPlan } from "./reading-status-form";

export function buildReadingStatusSchema({
  messages,
  progress,
  today,
}: {
  messages: {
    confirmLoss: string;
    dateFuture: string;
    dateInvalid: string;
    impressionMax: string;
    noteMax: string;
    pageOverTotal: string;
  };
  progress: Nullable<ReadingProgressView>;
  today: string;
}) {
  return z
    .object({
      confirmLoss: z.boolean(),
      currentPage: z
        .number()
        .int()
        .min(0)
        .max(READING_CURRENT_PAGE_CEILING, messages.pageOverTotal),
      date: z
        .string()
        .refine((value) => ISO_DAY.pattern.test(value), messages.dateInvalid)
        .refine((value) => !isAfter(parseISO(value), parseISO(today)), messages.dateFuture),
      impression: z.string().max(READING_FORM_LIMITS.impression, messages.impressionMax),
      note: z.string().max(READING_FORM_LIMITS.note, messages.noteMax),
      rating: z.literal(0).or(z.number().min(0.5).max(READING_FORM_LIMITS.rating).multipleOf(0.5)),
      resetPage: z.boolean(),
      status: ReadingStatusSchema,
    })
    .refine(
      (values) =>
        values.confirmLoss ||
        (readingResetPlan({ progress, status: values.status })?.losses.length ?? 0) === 0,
      { message: messages.confirmLoss, path: ["confirmLoss"] },
    );
}
