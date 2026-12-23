"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon } from "@/components/icons";
import { FieldError } from "@/components/ui/field-error";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { CharacterFactBookChoice } from "../model/character-fact-books";
import type { CharacterFactFormErrors } from "../model/character-fact-form-schema";

export const CHARACTER_FACT_BOOK_FIELD_ID = "character-fact-book";

const BOOK_FIELD = {
  errorId: "character-fact-book-error",
  hintId: "character-fact-book-hint",
  id: CHARACTER_FACT_BOOK_FIELD_ID,
  unselected: "",
} as const;

type CharacterFactBookFieldProps = {
  books: CharacterFactBookChoice;
  error: CharacterFactFormErrors["bookId"];
  onChange: (bookId: string) => void;
  value: Nullable<string>;
};

export function CharacterFactBookField({
  books,
  error,
  onChange,
  value,
}: CharacterFactBookFieldProps) {
  const t = useTranslations("characters.facts.form");

  if (books.kind === "fixed") {
    return (
      <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <UiIcon className="shrink-0 text-icon" name="book" size={14} />
        <span className="min-w-0 wrap-anywhere">
          {t("bookCaption", { title: books.book.title })}
        </span>
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FormFieldLabel htmlFor={BOOK_FIELD.id} requirement="required">
        {t("book")}
      </FormFieldLabel>
      <Select onValueChange={onChange} value={value ?? BOOK_FIELD.unselected}>
        <SelectTrigger
          aria-describedby={
            error === undefined ? BOOK_FIELD.hintId : `${BOOK_FIELD.errorId} ${BOOK_FIELD.hintId}`
          }
          aria-invalid={error !== undefined}
          aria-required
          className="w-full data-[size=default]:h-10"
          id={BOOK_FIELD.id}
        >
          <SelectValue placeholder={t("bookPlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          {books.books.map((book) => (
            <SelectItem key={book.id} value={book.id}>
              {book.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError error={error} id={BOOK_FIELD.errorId} />
      <p className="text-xs text-muted-foreground" id={BOOK_FIELD.hintId}>
        {t("bookHint")}
      </p>
    </div>
  );
}
