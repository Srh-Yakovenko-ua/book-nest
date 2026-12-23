import type {
  CharacterAggregateFactView,
  CreateCharacterFactInput,
  Nullable,
  UpdateCharacterFactInput,
} from "@app/shared";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { CHARACTER_FACT_INPUT_LIMITS } from "@app/shared";
import { z } from "zod";

import type { BookPageCeiling } from "@/lib/book-page-ceiling";

import type { CharacterFactBookChoice } from "./character-fact-books";

export type CharacterFactFormControl = Control<
  CharacterFactFormInput,
  unknown,
  CharacterFactFormValues
>;

export type CharacterFactFormErrors = FieldErrors<CharacterFactFormInput>;

export type CharacterFactFormInput = z.input<CharacterFactFormSchema>;

export type CharacterFactFormMessages = {
  bookRequired: string;
  chapterTooLong: string;
  pageExceedsBook: string;
  pageNotPositive: string;
  pageTooLarge: string;
  textRequired: string;
  textTooLong: string;
  titleRequired: string;
  titleTooLong: string;
};

export type CharacterFactFormRegister = UseFormRegister<CharacterFactFormInput>;

export type CharacterFactFormTarget =
  | { books: CharacterFactBookChoice; mode: "create" }
  | { fact: CharacterAggregateFactView; mode: "edit" };

export type CharacterFactFormValues = z.output<CharacterFactFormSchema>;

type CharacterFactFormChange = {
  baseline: CharacterFactFormInput;
  current: CharacterFactFormInput;
};

type CharacterFactFormSchema = ReturnType<typeof buildCharacterFactFormSchema>;

type SavedFactLocation = { chapter: string; page: Nullable<number> };

export function buildCharacterFactFormSchema({
  books,
  messages,
  pageCeiling,
  savedLocation,
}: {
  books: CharacterFactBookChoice;
  messages: CharacterFactFormMessages;
  pageCeiling: BookPageCeiling;
  savedLocation: SavedFactLocation;
}) {
  const pageMessage =
    pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageTooLarge;

  return z.object({
    bookId: z
      .string()
      .nullable()
      .refine((bookId) => isFactBookSelectable({ bookId, books }), {
        error: messages.bookRequired,
      }),
    chapter: z
      .string()
      .trim()
      .refine(
        (chapter) =>
          chapter.length <= CHARACTER_FACT_INPUT_LIMITS.chapterMax ||
          chapter === savedLocation.chapter.trim(),
        { error: messages.chapterTooLong },
      ),
    page: z
      .number({ error: messages.pageNotPositive })
      .int({ error: messages.pageNotPositive })
      .positive({ error: messages.pageNotPositive })
      .refine((page) => page <= pageCeiling.max || page === savedLocation.page, {
        error: pageMessage,
      })
      .nullable(),
    text: z
      .string()
      .trim()
      .min(1, { error: messages.textRequired })
      .max(CHARACTER_FACT_INPUT_LIMITS.textMax, { error: messages.textTooLong }),
    title: z
      .string()
      .trim()
      .min(1, { error: messages.titleRequired })
      .max(CHARACTER_FACT_INPUT_LIMITS.titleMax, { error: messages.titleTooLong }),
  });
}

export function characterFactFormBooksOf(target: CharacterFactFormTarget): CharacterFactBookChoice {
  return target.mode === "edit" ? { book: target.fact.book, kind: "fixed" } : target.books;
}

export function characterFactFormDefaults(target: CharacterFactFormTarget): CharacterFactFormInput {
  const books = characterFactFormBooksOf(target);
  const bookId = books.kind === "fixed" ? books.book.id : null;
  if (target.mode === "create") return { bookId, chapter: "", page: null, text: "", title: "" };

  const { fact } = target;
  return {
    bookId,
    chapter: fact.chapter ?? "",
    page: fact.page,
    text: fact.text,
    title: fact.title,
  };
}

export function characterFactFormPatch({
  baseline,
  current,
}: CharacterFactFormChange): Nullable<UpdateCharacterFactInput> {
  const saved = factInputOf(baseline);
  const next = factInputOf(current);
  const patch: UpdateCharacterFactInput = {
    ...(next.chapter === saved.chapter ? {} : { chapter: next.chapter }),
    ...(next.page === saved.page ? {} : { page: next.page }),
    ...(next.text === saved.text ? {} : { text: next.text }),
    ...(next.title === saved.title ? {} : { title: next.title }),
  };

  return Object.keys(patch).length === 0 ? null : patch;
}

export function isCharacterFactDraftChanged({
  baseline,
  current,
}: CharacterFactFormChange): boolean {
  return (
    baseline.bookId !== current.bookId || characterFactFormPatch({ baseline, current }) !== null
  );
}

export function isFactBookSelectable({
  bookId,
  books,
}: {
  bookId: Nullable<string>;
  books: CharacterFactBookChoice;
}): boolean {
  if (bookId === null) return false;
  return books.kind === "fixed"
    ? books.book.id === bookId
    : books.books.some((book) => book.id === bookId);
}

export function losesFactLocation({ chapter, page }: SavedFactLocation): boolean {
  return chapter.trim() !== "" || page !== null;
}

export function toCreateCharacterFactInput(
  values: CharacterFactFormValues,
): CreateCharacterFactInput {
  return factInputOf(values);
}

function factInputOf(values: CharacterFactFormInput) {
  const chapter = values.chapter.trim();

  return {
    chapter: chapter.length === 0 ? null : chapter,
    page: values.page,
    text: values.text.trim(),
    title: values.title.trim(),
  } satisfies CreateCharacterFactInput;
}
