import type {
  CreateNoteInput,
  CreateSeriesNoteInput,
  NoteBookPreview,
  NoteSeriesPreview,
  NoteView,
  Nullable,
  UpdateNoteInput,
} from "@app/shared";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { NOTE_INPUT_LIMITS, NoteCategorySchema } from "@app/shared";
import { z } from "zod";

import type { BookPageCeiling } from "@/lib/book-page-ceiling";

import { assertNever } from "@/lib/assert-never";

import type { NoteCharacterOption } from "./note-characters";
import type { NoteEntityRef } from "./note-entity";

import { NOTE_CHARACTERS_CATEGORY, NOTE_CUSTOM_CATEGORY } from "./note-categories";
import { linkedCharacterIds, noteCharacterOption, sameCharacterSet } from "./note-characters";

export type NoteCreateRequest =
  | { book: NoteBookPreview; input: CreateNoteInput; type: "book" }
  | { input: CreateSeriesNoteInput; series: NoteSeriesPreview; type: "series" };

export type NoteFormControl = Control<NoteFormInput, unknown, NoteFormValues>;

export type NoteFormErrors = FieldErrors<NoteFormInput>;

export type NoteFormInput = z.input<NoteFormSchema>;

export type NoteFormMessages = {
  chapterTooLong: string;
  charactersTooMany: string;
  customCategoryTooLong: string;
  entityRequired: string;
  pageExceedsBook: string;
  pageNotPositive: string;
  textEmpty: string;
  textTooLong: string;
  titleTooLong: string;
};

export type NoteFormRegister = UseFormRegister<NoteFormInput>;

export type NoteFormValues = z.output<NoteFormSchema>;

type NoteFormSchema = ReturnType<typeof buildNoteFormSchema>;

export function buildNoteFormSchema(messages: NoteFormMessages, pageCeiling: BookPageCeiling) {
  const pageMessage =
    pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageNotPositive;

  return z.object({
    category: NoteCategorySchema.nullable(),
    chapter: z
      .string()
      .trim()
      .max(NOTE_INPUT_LIMITS.chapterMax, { error: messages.chapterTooLong }),
    characters: z
      .array(z.custom<NoteCharacterOption>())
      .max(NOTE_INPUT_LIMITS.charactersMax, { error: messages.charactersTooMany }),
    customCategory: z
      .string()
      .trim()
      .max(NOTE_INPUT_LIMITS.customCategoryMax, { error: messages.customCategoryTooLong }),
    entity: z
      .custom<NoteEntityRef>()
      .nullable()
      .refine((entity) => entity !== null, { error: messages.entityRequired }),
    isFavorite: z.boolean(),
    isPinned: z.boolean(),
    isSavedLocationRemoved: z.boolean(),
    isSpoiler: z.boolean(),
    page: z
      .number()
      .int()
      .positive({ error: messages.pageNotPositive })
      .max(pageCeiling.max, { error: pageMessage })
      .nullable(),
    text: z
      .string()
      .trim()
      .min(1, { error: messages.textEmpty })
      .max(NOTE_INPUT_LIMITS.textMax, { error: messages.textTooLong }),
    title: z.string().trim().max(NOTE_INPUT_LIMITS.titleMax, { error: messages.titleTooLong }),
  });
}

export function noteCreateRequest(values: NoteFormValues): NoteCreateRequest {
  const { entity } = values;

  switch (entity.type) {
    case "book":
      return {
        book: entity.book,
        input: {
          ...noteOwnedInput(values),
          ...bookLocationInput(values),
          ...(values.characters.length === 0 ? {} : { characterIds: characterIdsOf(values) }),
        },
        type: "book",
      };
    case "series":
      return { input: noteOwnedInput(values), series: entity.series, type: "series" };
    default:
      return assertNever(entity);
  }
}

export function noteFormDefaults({
  character,
  entity,
  note,
}: {
  character?: NoteCharacterOption;
  entity: Nullable<NoteEntityRef>;
  note?: NoteView;
}): NoteFormInput {
  if (note !== undefined) return noteEditDefaults(entity, note);

  return {
    category: character === undefined ? null : NOTE_CHARACTERS_CATEGORY,
    chapter: "",
    characters: character === undefined ? [] : [character],
    customCategory: "",
    entity,
    isFavorite: false,
    isPinned: false,
    isSavedLocationRemoved: false,
    isSpoiler: false,
    page: null,
    text: "",
    title: "",
  };
}

export function noteUpdateInput(note: NoteView, values: NoteFormValues): UpdateNoteInput {
  switch (note.entityType) {
    case "book":
      return {
        ...noteOwnedInput(values),
        ...bookLocationInput(values),
        ...(sameCharacterSet(characterIdsOf(values), linkedCharacterIds(note))
          ? {}
          : { characterIds: characterIdsOf(values) }),
      };
    case "series":
      return values.isSavedLocationRemoved
        ? { ...noteOwnedInput(values), chapter: null, page: null }
        : noteOwnedInput(values);
    default:
      return assertNever(note.entityType);
  }
}

function bookLocationInput(values: NoteFormValues): Pick<CreateNoteInput, "chapter" | "page"> {
  const chapter = values.chapter.trim();

  return {
    chapter: chapter.length > 0 ? chapter : null,
    page: values.page,
  };
}

function characterIdsOf(values: NoteFormValues): string[] {
  return values.characters.map(({ id }) => id);
}

function noteEditDefaults(entity: Nullable<NoteEntityRef>, note: NoteView): NoteFormInput {
  return {
    category: note.category,
    chapter: note.chapter ?? "",
    characters: note.characters.map(noteCharacterOption),
    customCategory: note.customCategory ?? "",
    entity,
    isFavorite: note.isFavorite,
    isPinned: note.isPinned,
    isSavedLocationRemoved: false,
    isSpoiler: note.isSpoiler,
    page: note.page,
    text: note.text,
    title: note.title ?? "",
  };
}

function noteOwnedInput(values: NoteFormValues): CreateSeriesNoteInput {
  const customCategory =
    values.category === NOTE_CUSTOM_CATEGORY ? values.customCategory.trim() : "";
  const title = values.title.trim();

  return {
    category: values.category,
    customCategory: customCategory.length > 0 ? customCategory : null,
    isFavorite: values.isFavorite,
    isPinned: values.isPinned,
    isSpoiler: values.isSpoiler,
    text: values.text.trim(),
    title: title.length > 0 ? title : null,
  };
}
