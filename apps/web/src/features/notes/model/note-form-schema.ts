import type {
  CreateNoteInput,
  CreateSeriesNoteInput,
  NoteBookPreview,
  NoteEntityType,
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
import { isPatchSaved } from "@/lib/is-patch-saved";

import type { NoteCharacterOption } from "./note-characters";
import type { NoteEntityRef } from "./note-entity";
import type { NoteLocation } from "./note-location";

import { NOTE_CHARACTERS_CATEGORY, NOTE_CUSTOM_CATEGORY } from "./note-categories";
import { linkedCharacterIds, noteCharacterOption, sameCharacterSet } from "./note-characters";
import { noteEntityId } from "./note-entity";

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
  pageNotWhole: string;
  pageTooLarge: string;
  textEmpty: string;
  textTooLong: string;
  titleTooLong: string;
};

export type NoteFormRegister = UseFormRegister<NoteFormInput>;

export type NoteFormValues = z.output<NoteFormSchema>;

type NoteFormChange = { baseline: NoteFormInput; current: NoteFormInput };

type NoteFormSchema = ReturnType<typeof buildNoteFormSchema>;

export function buildNoteFormSchema({
  messages,
  pageCeiling,
  savedLocation,
}: {
  messages: NoteFormMessages;
  pageCeiling: BookPageCeiling;
  savedLocation: NoteLocation;
}) {
  const pageMessage =
    pageCeiling.source === "book" ? messages.pageExceedsBook : messages.pageTooLarge;
  const savedChapter = savedLocation.chapter?.trim();

  return z.object({
    category: NoteCategorySchema.nullable(),
    chapter: z
      .string()
      .trim()
      .refine(
        (chapter) => chapter.length <= NOTE_INPUT_LIMITS.chapterMax || chapter === savedChapter,
        { error: messages.chapterTooLong },
      ),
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
      .number({ error: messages.pageNotWhole })
      .int({ error: messages.pageNotWhole })
      .positive({ error: messages.pageNotPositive })
      .refine((page) => page <= pageCeiling.max || page === savedLocation.page, {
        error: pageMessage,
      })
      .nullable(),
    text: z
      .string()
      .trim()
      .min(1, { error: messages.textEmpty })
      .max(NOTE_INPUT_LIMITS.textMax, { error: messages.textTooLong }),
    title: z.string().trim().max(NOTE_INPUT_LIMITS.titleMax, { error: messages.titleTooLong }),
  });
}

export function hasNoteDetails(values: NoteFormInput): boolean {
  return (
    values.category !== null ||
    values.chapter.trim() !== "" ||
    values.characters.length > 0 ||
    values.isFavorite ||
    values.isPinned ||
    values.title.trim() !== ""
  );
}

export function isNoteDraftChanged({
  baseline,
  current,
  entityType,
}: NoteFormChange & { entityType: NoteEntityType }): boolean {
  return (
    entityIdOf(current) !== entityIdOf(baseline) ||
    noteFormPatch({ baseline, current, entityType }) !== null
  );
}

export function isNotePatchSaved({
  note,
  patch,
}: {
  note: NoteView;
  patch: UpdateNoteInput;
}): boolean {
  const { characterIds, ...ownPatch } = patch;
  if (!isPatchSaved({ patch: ownPatch, record: note })) return false;
  return characterIds === undefined || sameCharacterSet(characterIds, linkedCharacterIds(note));
}

export function losesDetailsOnBookChange({
  fixedCharacterId,
  values,
}: {
  fixedCharacterId: Nullable<string>;
  values: Pick<NoteFormInput, "chapter" | "characters" | "page">;
}): boolean {
  return (
    values.chapter.trim() !== "" ||
    values.page !== null ||
    values.characters.some(({ id }) => id !== fixedCharacterId)
  );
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

export function noteFormPatch({
  baseline,
  current,
  entityType,
}: NoteFormChange & { entityType: NoteEntityType }): Nullable<UpdateNoteInput> {
  const saved = noteOwnedInput(baseline);
  const next = noteOwnedInput(current);
  const patch: UpdateNoteInput = {
    ...(next.category === saved.category ? {} : { category: next.category }),
    ...(next.customCategory === saved.customCategory
      ? {}
      : { customCategory: next.customCategory }),
    ...(next.isFavorite === saved.isFavorite ? {} : { isFavorite: next.isFavorite }),
    ...(next.isPinned === saved.isPinned ? {} : { isPinned: next.isPinned }),
    ...(next.isSpoiler === saved.isSpoiler ? {} : { isSpoiler: next.isSpoiler }),
    ...(next.text === saved.text ? {} : { text: next.text }),
    ...(next.title === saved.title ? {} : { title: next.title }),
    ...entityPatch({ baseline, current, entityType }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

function bookContextPatch({ baseline, current }: NoteFormChange): UpdateNoteInput {
  const saved = bookLocationInput(baseline);
  const next = bookLocationInput(current);
  const characterIds = characterIdsOf(current);

  return {
    ...(next.chapter === saved.chapter ? {} : { chapter: next.chapter }),
    ...(next.page === saved.page ? {} : { page: next.page }),
    ...(sameCharacterSet(characterIds, characterIdsOf(baseline)) ? {} : { characterIds }),
  };
}

function bookLocationInput(values: NoteFormInput): Pick<CreateNoteInput, "chapter" | "page"> {
  const chapter = values.chapter.trim();

  return {
    chapter: chapter.length > 0 ? chapter : null,
    page: values.page,
  };
}

function characterIdsOf(values: NoteFormInput): string[] {
  return values.characters.map(({ id }) => id);
}

function entityIdOf({ entity }: NoteFormInput): Nullable<string> {
  return entity === null ? null : noteEntityId(entity);
}

function entityPatch({
  baseline,
  current,
  entityType,
}: NoteFormChange & { entityType: NoteEntityType }): UpdateNoteInput {
  switch (entityType) {
    case "book":
      return bookContextPatch({ baseline, current });
    case "series":
      return current.isSavedLocationRemoved && !baseline.isSavedLocationRemoved
        ? { chapter: null, page: null }
        : {};
    default:
      return assertNever(entityType);
  }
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

function noteOwnedInput(values: NoteFormInput): CreateSeriesNoteInput {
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
