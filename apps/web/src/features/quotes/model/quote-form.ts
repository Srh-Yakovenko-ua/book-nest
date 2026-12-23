import type { CreateQuoteInput, Nullable, QuoteView, UpdateQuoteInput } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { z } from "zod";

import type { BookSelectOption } from "@/features/books/model/book-select-option";
import type { BookPageCeiling } from "@/lib/book-page-ceiling";

import { BookSelectOptionSchema } from "@/features/books/model/book-select-option";

import type { QuoteDraft } from "./quote-submission";

export type QuoteFormApi = UseFormReturn<QuoteFormValues>;

export type QuoteFormMessages = {
  bookRequired: string;
  chapterMax: string;
  commentMax: string;
  pageExceedsBook: string;
  pageMax: string;
  pageMin: string;
  pageWhole: string;
  textMax: string;
  textRequired: string;
};

export type QuoteFormValues = {
  book: Nullable<BookSelectOption>;
  chapter: string;
  comment: string;
  isFavorite: boolean;
  isSpoiler: boolean;
  page: string;
  text: string;
};

type QuoteFormChange = { baseline: QuoteFormValues; current: QuoteFormValues };

export function buildQuoteFormSchema({
  baseline,
  messages,
  pageCeiling,
}: {
  baseline: QuoteFormValues;
  messages: QuoteFormMessages;
  pageCeiling: BookPageCeiling;
}) {
  return z.object({
    book: BookSelectOptionSchema.nullable().refine((value) => value !== null, {
      message: messages.bookRequired,
    }),
    chapter: z
      .string()
      .refine(
        (value) =>
          value.trim().length <= QUOTE_INPUT_LIMITS.chapterMax ||
          value.trim() === baseline.chapter.trim(),
        { message: messages.chapterMax },
      ),
    comment: z.string().refine((value) => value.trim().length <= QUOTE_INPUT_LIMITS.commentMax, {
      message: messages.commentMax,
    }),
    isFavorite: z.boolean(),
    isSpoiler: z.boolean(),
    page: z
      .string()
      .refine((value) => isBlank(value) || Number.isInteger(Number(value)), {
        message: messages.pageWhole,
      })
      .refine((value) => isBlank(value) || Number(value) >= QUOTE_INPUT_LIMITS.pageMin, {
        message: messages.pageMin,
      })
      .refine(
        (value) =>
          isBlank(value) ||
          Number(value) <= pageCeiling.max ||
          pageOf(value) === pageOf(baseline.page),
        {
          message: pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageMax,
        },
      ),
    text: z
      .string()
      .refine((value) => !isBlank(value), { message: messages.textRequired })
      .refine((value) => value.trim().length <= QUOTE_INPUT_LIMITS.textMax, {
        message: messages.textMax,
      }),
  });
}

export function hasQuoteDetails({ chapter, comment, isFavorite }: QuoteFormValues): boolean {
  return isFavorite || !isBlank(chapter) || !isBlank(comment);
}

export function isQuoteDraftChanged({ baseline, current }: QuoteFormChange): boolean {
  return baseline.book?.id !== current.book?.id || quoteFormPatch({ baseline, current }) !== null;
}

export function losesQuoteLocation({ chapter, page }: QuoteFormValues): boolean {
  return !isBlank(chapter) || !isBlank(page);
}

export function quoteDraftOf(values: QuoteFormValues): Nullable<QuoteDraft> {
  if (values.book === null) return null;
  return { bookId: values.book.id, input: quoteInputOf(values) };
}

export function quoteFormDefaults({
  book,
  quote,
}: {
  book: Nullable<BookSelectOption>;
  quote?: QuoteView;
}): QuoteFormValues {
  return {
    book,
    chapter: quote?.chapter ?? "",
    comment: quote?.comment ?? "",
    isFavorite: quote?.isFavorite ?? false,
    isSpoiler: quote?.isSpoiler ?? false,
    page: quote?.page == null ? "" : String(quote.page),
    text: quote?.text ?? "",
  };
}

export function quoteFormPatch({ baseline, current }: QuoteFormChange): Nullable<UpdateQuoteInput> {
  const saved = quoteInputOf(baseline);
  const next = quoteInputOf(current);
  const patch: UpdateQuoteInput = {
    ...(next.chapter === saved.chapter ? {} : { chapter: next.chapter }),
    ...(next.comment === saved.comment ? {} : { comment: next.comment }),
    ...(next.isFavorite === saved.isFavorite ? {} : { isFavorite: next.isFavorite }),
    ...(next.isSpoiler === saved.isSpoiler ? {} : { isSpoiler: next.isSpoiler }),
    ...(next.page === saved.page ? {} : { page: next.page }),
    ...(next.text === saved.text ? {} : { text: next.text }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

function pageOf(value: string): Nullable<number> {
  return isBlank(value) ? null : Number(value);
}

function quoteInputOf(values: QuoteFormValues) {
  const chapter = values.chapter.trim();
  const comment = values.comment.trim();

  return {
    chapter: chapter.length === 0 ? null : chapter,
    comment: comment.length === 0 ? null : comment,
    isFavorite: values.isFavorite,
    isSpoiler: values.isSpoiler,
    page: pageOf(values.page),
    text: values.text.trim(),
  } satisfies CreateQuoteInput & UpdateQuoteInput;
}
