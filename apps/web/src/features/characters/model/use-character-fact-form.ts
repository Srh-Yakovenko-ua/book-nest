"use client";

import type { Nullable } from "@app/shared";

import { CHARACTER_FACT_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useBookPagesCount } from "@/features/books/api/use-book";
import { bookPageCeiling } from "@/lib/book-page-ceiling";

import type { CharacterFactBookChoice } from "./character-fact-books";
import type {
  CharacterFactFormInput,
  CharacterFactFormMessages,
  CharacterFactFormValues,
} from "./character-fact-form-schema";

import {
  buildCharacterFactFormSchema,
  isCharacterFactDraftChanged,
  isFactBookSelectable,
  losesFactLocation,
} from "./character-fact-form-schema";

export function useCharacterFactForm({
  baseline,
  books,
}: {
  baseline: CharacterFactFormInput;
  books: CharacterFactBookChoice;
}) {
  const t = useTranslations("characters.facts.form.errors");
  const tRequired = useTranslations("common.form.required");
  const [heldBookId, setHeldBookId] = useState<Nullable<string>>(null);
  const form = useForm<CharacterFactFormInput, unknown, CharacterFactFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(
        buildCharacterFactFormSchema({ books, messages, pageCeiling, savedLocation: baseline }),
      )(values, context, options),
    shouldFocusError: false,
  });
  const { clearErrors, control, getFieldState, getValues, setValue, trigger } = form;

  const pickedBookId = useWatch({ control, name: "bookId" });
  const bookId = isFactBookSelectable({ bookId: pickedBookId, books }) ? pickedBookId : null;
  const pagesCount = useBookPagesCount(bookId);
  const pageCeiling = bookPageCeiling({
    pagesCount,
    technicalMax: CHARACTER_FACT_INPUT_LIMITS.pageMax,
  });
  const messages: CharacterFactFormMessages = {
    bookRequired: tRequired("book"),
    chapterTooLong: t("chapterTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.chapterMax }),
    pageExceedsBook: t("pageExceedsBook", { max: pageCeiling.max }),
    pageNotPositive: t("pageNotPositive"),
    pageTooLarge: t("pageTooLarge"),
    textRequired: t("textRequired"),
    textTooLong: t("textTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.textMax }),
    titleRequired: t("titleRequired"),
    titleTooLong: t("titleTooLong", { max: CHARACTER_FACT_INPUT_LIMITS.titleMax }),
  };
  const isChanged = useWatch({
    compute: (current: CharacterFactFormInput) =>
      isCharacterFactDraftChanged({ baseline, current }),
    control,
  });

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === null) return;
    void trigger("page");
  }, [bookId, getFieldState, getValues, pageCeiling.max, trigger]);

  function writeBook(nextBookId: string) {
    setValue("bookId", nextBookId, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
  }

  function changeBook(nextBookId: string) {
    writeBook(nextBookId);
    setValue("chapter", "", { shouldDirty: true });
    setValue("page", null, { shouldDirty: true });
    clearErrors(["chapter", "page"]);
  }

  function requestBookChange(nextBookId: string) {
    if (bookId === null || bookId === nextBookId || !losesFactLocation(getValues())) {
      writeBook(nextBookId);
      return;
    }
    setHeldBookId(nextBookId);
  }

  return {
    bookChangeGuard: {
      onConfirm: () => {
        if (heldBookId !== null) changeBook(heldBookId);
        setHeldBookId(null);
      },
      onKeep: () => setHeldBookId(null),
      open: heldBookId !== null,
    },
    bookId,
    form,
    isChanged,
    pageMax: pageCeiling.max,
    requestBookChange,
  };
}
