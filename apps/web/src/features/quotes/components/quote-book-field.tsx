"use client";

import type { Nullable } from "@app/shared";
import type { Control, FieldErrors } from "react-hook-form";

import { useTranslations } from "next-intl";
import { Controller } from "react-hook-form";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { FormFieldLabel } from "@/components/form-field-label";
import { PickerNoEntities } from "@/components/picker-no-entities";
import { FieldError } from "@/components/ui/field-error";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { BookSingleSelectValue } from "@/features/books/components/book-single-select-value";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { toBookSelectOption } from "@/features/books/model/book-select-option";

import type { QuoteFormValues } from "../model/quote-form";

const QUOTE_BOOK_FIELD = {
  addFirstBookHref: BOOK_CREATE_PATH,
  errorId: "quote-book-error",
  id: "quote-book",
  labelId: "quote-book-label",
} as const;

export const QUOTE_BOOK_FIELD_SELECTOR = `#${QUOTE_BOOK_FIELD.id}, [aria-labelledby="${QUOTE_BOOK_FIELD.labelId}"] button`;

type QuoteBookFieldProps = {
  control: Control<QuoteFormValues>;
  error: FieldErrors<QuoteFormValues>["book"];
  fixedBook: Nullable<BookSelectOption>;
  onBookRequest: (book: BookSelectOption) => void;
};

export function QuoteBookField({ control, error, fixedBook, onBookRequest }: QuoteBookFieldProps) {
  const t = useTranslations("quotes.dialog");

  if (fixedBook !== null) {
    return (
      <div aria-labelledby={QUOTE_BOOK_FIELD.labelId} className="flex flex-col gap-2" role="group">
        <FormFieldLabel id={QUOTE_BOOK_FIELD.labelId}>{t("book")}</FormFieldLabel>
        <BookSingleSelectValue book={fixedBook} />
      </div>
    );
  }

  return <QuoteBookPicker control={control} error={error} onBookRequest={onBookRequest} />;
}

function QuoteBookPicker({
  control,
  error,
  onBookRequest,
}: Omit<QuoteBookFieldProps, "fixedBook">) {
  const t = useTranslations("quotes.dialog");
  const tPicker = useTranslations("quotes.dialog.bookPicker");
  const tBooks = useTranslations("books");
  const library = useLibraryPresence();
  const hasNoBooks = library.kind === "ready" && library.total === 0;

  return (
    <div className="flex flex-col gap-2">
      <FormFieldLabel id={QUOTE_BOOK_FIELD.labelId} requirement="required">
        {t("book")}
      </FormFieldLabel>
      {hasNoBooks ? (
        <PickerNoEntities
          action={{
            href: QUOTE_BOOK_FIELD.addFirstBookHref,
            icon: "plus",
            label: tBooks("firstBook.cta"),
          }}
          message={tPicker("noBooks")}
        />
      ) : (
        <Controller
          control={control}
          name="book"
          render={({ field }) => (
            <BookSingleSelectPicker
              describedBy={error === undefined ? undefined : QUOTE_BOOK_FIELD.errorId}
              id={QUOTE_BOOK_FIELD.id}
              invalid={error !== undefined}
              labelledBy={QUOTE_BOOK_FIELD.labelId}
              labels={{
                change: tPicker("change"),
                collapse: tPicker("collapse"),
                empty: tPicker("empty"),
                loadError: tPicker("loadError"),
                loading: tPicker("loading"),
                loadMoreError: tPicker("loadMoreError"),
                noMatch: tPicker("noMatch"),
                results: tPicker("results"),
                resultsCount: (count) => tPicker("resultsCount", { count }),
                retry: tPicker("retry"),
                search: tPicker("search"),
              }}
              onChange={(nextBook) => onBookRequest(toBookSelectOption(nextBook))}
              ref={field.ref}
              required
              value={field.value}
            />
          )}
        />
      )}
      <FieldError error={error} id={QUOTE_BOOK_FIELD.errorId} />
    </div>
  );
}
