"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { CharacterFactBookChoice } from "../model/character-fact-books";

const BOOK_FIELD = {
  hintId: "character-fact-book-hint",
  id: "character-fact-book",
  unselected: "",
} as const;

type CharacterFactBookFieldProps = {
  books: CharacterFactBookChoice;
  disabled: boolean;
  onChange: (bookId: string) => void;
  value: Nullable<string>;
};

export function CharacterFactBookField({
  books,
  disabled,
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
      <Label htmlFor={BOOK_FIELD.id}>
        {t("book")}{" "}
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      </Label>
      <Select disabled={disabled} onValueChange={onChange} value={value ?? BOOK_FIELD.unselected}>
        <SelectTrigger
          aria-describedby={BOOK_FIELD.hintId}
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
      <p className="text-xs text-muted-foreground" id={BOOK_FIELD.hintId}>
        {t("bookHint")}
      </p>
    </div>
  );
}
