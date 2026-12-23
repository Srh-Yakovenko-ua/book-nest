"use client";

import type { NoteEntityType, Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { NOTE_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useBookPagesCount } from "@/features/books/api/use-book";
import { bookPageCeiling } from "@/lib/book-page-ceiling";

import type { NoteFormInput, NoteFormMessages, NoteFormValues } from "../model/note-form-schema";

import { buildNoteFormSchema, isNoteDraftChanged } from "../model/note-form-schema";
import { useNoteBookContext } from "./use-note-book-context";

export type NoteFormApi = UseFormReturn<NoteFormInput, unknown, NoteFormValues>;

export function useNoteForm({
  baseline,
  entityType,
  fixedCharacterId,
}: {
  baseline: NoteFormInput;
  entityType: NoteEntityType;
  fixedCharacterId: Nullable<string>;
}) {
  const tErrors = useTranslations("notes.errors");
  const tFormErrors = useTranslations("common.form.errors");
  const form = useForm<NoteFormInput, unknown, NoteFormValues>({
    defaultValues: baseline,
    mode: "onChange",
    resolver: (values, context, options) =>
      zodResolver(buildNoteFormSchema({ messages, pageCeiling, savedLocation }))(
        values,
        context,
        options,
      ),
    shouldFocusError: false,
  });
  const { control, getFieldState, getValues, trigger } = form;

  const selectedEntity = useWatch({ control, name: "entity" });
  const selectedBookId = selectedEntity?.type === "book" ? selectedEntity.book.id : null;
  const pagesCount = useBookPagesCount(selectedBookId);
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: NOTE_INPUT_LIMITS.pageMax });
  const savedLocation = { chapter: baseline.chapter, page: baseline.page };
  const messages: NoteFormMessages = {
    chapterTooLong: tErrors("chapterTooLong"),
    charactersTooMany: tErrors("charactersTooMany", { max: NOTE_INPUT_LIMITS.charactersMax }),
    customCategoryTooLong: tErrors("customCategoryTooLong", {
      max: NOTE_INPUT_LIMITS.customCategoryMax,
    }),
    entityRequired: tErrors(`entityRequired.${entityType}`),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pageCeiling.max }),
    pageNotPositive: tErrors("pageNotPositive"),
    pageNotWhole: tFormErrors("wholeNumber"),
    pageTooLarge: tFormErrors("tooLarge", { max: pageCeiling.max }),
    textEmpty: tErrors("textEmpty"),
    textTooLong: tErrors("textTooLong", { max: NOTE_INPUT_LIMITS.textMax }),
    titleTooLong: tErrors("titleTooLong", { max: NOTE_INPUT_LIMITS.titleMax }),
  };
  const isChanged = useWatch({
    compute: (current: NoteFormInput) => isNoteDraftChanged({ baseline, current, entityType }),
    control,
  });
  const bookContext = useNoteBookContext({ fixedCharacterId, form });

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === null) return;
    void trigger("page");
  }, [getFieldState, getValues, pageCeiling.max, trigger]);

  return { bookContext, form, isChanged, pageMax: pageCeiling.max, selectedBookId };
}
