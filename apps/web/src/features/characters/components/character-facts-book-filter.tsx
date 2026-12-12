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

import type { CharacterFactBooks } from "../model/character-fact-books";

const BOOK_FILTER = {
  allBooks: "__all__",
  id: "character-facts-book-filter",
} as const;

type CharacterFactsBookFilterProps = Pick<CharacterFactBooks, "books" | "filter"> & {
  onChange: (bookId: Nullable<string>) => void;
};

export function CharacterFactsBookFilter({
  books,
  filter,
  onChange,
}: CharacterFactsBookFilterProps) {
  const t = useTranslations("characters.facts.filter");
  const [onlyBook, ...otherBooks] = books;

  if (onlyBook === undefined) return null;

  if (otherBooks.length === 0) {
    return (
      <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <UiIcon className="shrink-0 text-icon" name="book" size={14} />
        <span className="min-w-0 wrap-anywhere">{t("source", { title: onlyBook.title })}</span>
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:w-72">
      <Label htmlFor={BOOK_FILTER.id}>{t("label")}</Label>
      <Select
        onValueChange={(next) => onChange(next === BOOK_FILTER.allBooks ? null : next)}
        value={filter?.id ?? BOOK_FILTER.allBooks}
      >
        <SelectTrigger className="w-full data-[size=default]:h-10" id={BOOK_FILTER.id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BOOK_FILTER.allBooks}>{t("all")}</SelectItem>
          {books.map((book) => (
            <SelectItem key={book.id} value={book.id}>
              {book.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
