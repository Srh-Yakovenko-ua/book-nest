"use client";

import type { Nullable, SeriesBookView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SeriesCharactersContextSelectProps = {
  books: readonly SeriesBookView[];
  onChange: (bookId: string) => void;
  triggerRef?: Ref<HTMLButtonElement>;
  value: Nullable<string>;
};

export function SeriesCharactersContextSelect({
  books,
  onChange,
  triggerRef,
  value,
}: SeriesCharactersContextSelectProps) {
  const t = useTranslations("series.details.characters.context");
  const tHelp = useTranslations("settings.spoilerProtection.help");
  const tContext = useTranslations("common.spoiler.widerContext");
  const labelId = useId();
  const hintId = useId();
  const selectedBook = books.find((book) => book.id === value);

  function bookLabel(book: SeriesBookView): string {
    return book.partNumber === null
      ? book.title
      : t("option", { part: book.partNumber, title: book.title });
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="sr-only" id={labelId}>
        {t("label")}
      </span>
      <Select
        onValueChange={(next) => {
          if (next !== value) onChange(next);
        }}
        value={selectedBook?.id ?? ""}
      >
        <SelectTrigger
          aria-describedby={hintId}
          aria-labelledby={labelId}
          className="w-full min-w-0 sm:max-w-sm"
          ref={triggerRef}
        >
          <SelectValue placeholder={tContext("chooseBook")}>
            {selectedBook === undefined ? null : (
              <span className="truncate">{t("asOf", { book: bookLabel(selectedBook) })}</span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {books.map((book) => (
            <SelectItem key={book.id} value={book.id}>
              {bookLabel(book)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground" id={hintId}>
        {tHelp("sources")}
      </p>
    </div>
  );
}
