"use client";

import type { Nullable } from "@app/shared";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { useBookPagesCount } from "@/features/books/api/use-book";
import { bookPageCeiling } from "@/lib/book-page-ceiling";

import type { QuoteFormMessages, QuoteFormValues } from "./quote-form";

import { buildQuoteFormSchema, isQuoteDraftChanged, losesQuoteLocation } from "./quote-form";

export function useQuoteForm(baseline: QuoteFormValues) {
  const tErrors = useTranslations("quotes.dialog.errors");
  const [heldBook, setHeldBook] = useState<Nullable<BookSelectOption>>(null);
  const form = useForm<QuoteFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(buildQuoteFormSchema({ baseline, messages, pageCeiling }))(
        values,
        context,
        options,
      ),
    shouldFocusError: false,
  });
  const { clearErrors, control, getFieldState, getValues, setValue, trigger } = form;

  const selectedBook = useWatch({ control, name: "book" });
  const pagesCount = useBookPagesCount(selectedBook?.id ?? null);
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: QUOTE_INPUT_LIMITS.pageMax });
  const messages: QuoteFormMessages = {
    bookRequired: tErrors("bookRequired"),
    chapterMax: tErrors("chapterMax", { max: QUOTE_INPUT_LIMITS.chapterMax }),
    commentMax: tErrors("commentMax", { max: QUOTE_INPUT_LIMITS.commentMax }),
    pageExceedsBook: tErrors("pageExceedsBook", { max: pageCeiling.max }),
    pageMax: tErrors("pageMax", { max: pageCeiling.max }),
    pageMin: tErrors("pageMin"),
    pageWhole: tErrors("pageWhole"),
    textMax: tErrors("textMax", { max: QUOTE_INPUT_LIMITS.textMax }),
    textRequired: tErrors("textRequired"),
  };
  const isChanged = useWatch({
    compute: (current: QuoteFormValues) => isQuoteDraftChanged({ baseline, current }),
    control,
  });

  useEffect(() => {
    if (!getFieldState("page").isTouched && getValues("page") === "") return;
    void trigger("page");
  }, [getFieldState, getValues, pageCeiling.max, trigger]);

  function writeBook(book: BookSelectOption) {
    setValue("book", book, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
  }

  function changeBook(book: BookSelectOption) {
    writeBook(book);
    setValue("chapter", "", { shouldDirty: true });
    setValue("page", "", { shouldDirty: true });
    clearErrors(["chapter", "page"]);
  }

  function requestBookChange(book: BookSelectOption) {
    const current = getValues("book");
    if (current === null || current.id === book.id || !losesQuoteLocation(getValues())) {
      writeBook(book);
      return;
    }
    setHeldBook(book);
  }

  return {
    bookChangeGuard: {
      onConfirm: () => {
        if (heldBook !== null) changeBook(heldBook);
        setHeldBook(null);
      },
      onKeep: () => setHeldBook(null),
      open: heldBook !== null,
    },
    form,
    isChanged,
    pageMax: pageCeiling.max,
    requestBookChange,
    selectedBookId: selectedBook?.id ?? null,
  };
}
