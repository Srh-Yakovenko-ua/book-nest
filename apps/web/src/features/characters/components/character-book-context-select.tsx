"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const BOOK_CONTEXT_VALUES = {
  allBooks: "__all__",
  subset: "",
} as const;

const BOOK_CONTEXT_STYLES = {
  label: "flex shrink-0 items-center gap-2 text-sm font-normal text-muted-foreground",
  panel:
    "flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:gap-3",
} as const;

type CharacterBookContextSelectProps = {
  allowsGlobal: boolean;
  books: readonly { id: string; title: string }[];
  onChange: (bookId: Nullable<string>) => void;
  selectedBookId: Nullable<string>;
  subsetLabel?: string;
};

export function CharacterBookContextSelect({
  allowsGlobal,
  books,
  onChange,
  selectedBookId,
  subsetLabel,
}: CharacterBookContextSelectProps) {
  const t = useTranslations("characters.page.hub.bookContext");
  const triggerId = useId();
  const [onlyBook, ...otherBooks] = books;

  if (onlyBook === undefined) return null;

  if (!allowsGlobal && otherBooks.length === 0) {
    return (
      <p className={BOOK_CONTEXT_STYLES.panel}>
        <span className={BOOK_CONTEXT_STYLES.label}>
          <UiIcon className="text-icon" name="book" size={16} />
          {t("label")}
        </span>
        <span className="min-w-0 text-sm wrap-anywhere text-foreground">{onlyBook.title}</span>
      </p>
    );
  }

  const selectedTitle = books.find((book) => book.id === selectedBookId)?.title ?? t("all");
  const currentLabel = subsetLabel ?? selectedTitle;
  const currentValue = <span className="truncate">{currentLabel}</span>;

  return (
    <div className={BOOK_CONTEXT_STYLES.panel}>
      <Label className={BOOK_CONTEXT_STYLES.label} htmlFor={triggerId}>
        <UiIcon className="text-icon" name="book" size={16} />
        {t("label")}
      </Label>
      <Select
        onValueChange={(next) => onChange(next === BOOK_CONTEXT_VALUES.allBooks ? null : next)}
        value={
          subsetLabel === undefined
            ? (selectedBookId ?? BOOK_CONTEXT_VALUES.allBooks)
            : BOOK_CONTEXT_VALUES.subset
        }
      >
        <SelectTrigger
          className="w-full min-w-0 data-placeholder:text-foreground data-[size=default]:h-10"
          id={triggerId}
          title={currentLabel}
        >
          <SelectValue placeholder={currentValue}>{currentValue}</SelectValue>
        </SelectTrigger>
        <SelectContent className="w-(--radix-select-trigger-width)">
          <SelectItem value={BOOK_CONTEXT_VALUES.allBooks}>{t("all")}</SelectItem>
          {books.map((book) => (
            <SelectItem className="wrap-anywhere" key={book.id} value={book.id}>
              {book.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
