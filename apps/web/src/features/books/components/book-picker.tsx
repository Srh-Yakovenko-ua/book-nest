"use client";

import type { BookView } from "@app/shared";
import type { MouseEvent, ReactNode } from "react";

import { useTranslations } from "next-intl";

import { BookThumb } from "@/components/book-thumb";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/status-badge";
import { readingStatuses } from "@/lib/book-status";
import { cn } from "@/lib/utils";

type BookPickerResultsProps = {
  editionById: ReadonlyMap<string, string>;
  isAtLimit: boolean;
  isLocked: boolean;
  onPick: (book: BookView) => void;
  onRemove: (book: BookView) => void;
  results: BookView[];
  selectedIds: ReadonlySet<string>;
};

type BookPickerSelectedProps = {
  books: BookView[];
  editionById: ReadonlyMap<string, string>;
  onLastRemoved: () => void;
  onRemove: (book: BookView) => void;
};

type NamedEdition = { book: BookView; edition: string };

export function BookPickerLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const t = useTranslations("books.singlePicker");

  return (
    <div className="flex flex-col items-center gap-3 p-4 text-center">
      <p className="text-sm break-words text-error" role="alert">
        {message}
      </p>
      <Button
        className="max-md:min-h-11"
        onClick={onRetry}
        size="sm"
        type="button"
        variant="secondary"
      >
        <UiIcon name="refresh" size={14} />
        {t("retry")}
      </Button>
    </div>
  );
}

export function BookPickerNotice({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center gap-3 p-4 text-center text-sm text-muted-foreground"
      role="status"
    >
      {children}
    </div>
  );
}

export function BookPickerResults({
  editionById,
  isAtLimit,
  isLocked,
  onPick,
  onRemove,
  results,
  selectedIds,
}: BookPickerResultsProps) {
  const tStatus = useTranslations("books.readingStatus.options");

  return (
    <ul className="flex flex-col gap-1 p-2">
      {results.map((book) => {
        const readingBase = readingStatuses.find((entry) => entry.value === book.readingStatus);
        const isSelected = selectedIds.has(book.id);
        const isDisabled = isLocked || (isAtLimit && !isSelected);
        const edition = editionById.get(book.id) ?? "";

        return (
          <li key={book.id}>
            <label
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg border border-transparent p-2 transition-colors",
                isDisabled
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:border-accent-border hover:bg-secondary/50",
              )}
            >
              <Checkbox
                aria-label={bookPickerName({ book, edition })}
                checked={isSelected}
                disabled={isDisabled}
                onCheckedChange={() => (isSelected ? onRemove(book) : onPick(book))}
              />
              <BookThumb book={book} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <BookPickerCaption book={book} edition={edition} />
                {readingBase === undefined ? null : (
                  <StatusBadge
                    className="self-start max-sm:h-5 max-sm:gap-1 max-sm:px-2 max-sm:text-[0.6875rem] max-sm:[&>svg]:size-3"
                    entry={{ ...readingBase, label: tStatus(book.readingStatus) }}
                  />
                )}
              </div>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

export function BookPickerSelected({
  books,
  editionById,
  onLastRemoved,
  onRemove,
}: BookPickerSelectedProps) {
  const t = useTranslations("books.multiPicker");

  function removeAndMoveFocus({
    book,
    event,
  }: {
    book: BookView;
    event: MouseEvent<HTMLButtonElement>;
  }) {
    const item = event.currentTarget.closest("li");
    const neighbour = item?.nextElementSibling ?? item?.previousElementSibling;
    const nextRemove = neighbour?.querySelector("button");
    onRemove(book);
    if (nextRemove === null || nextRemove === undefined) onLastRemoved();
    else nextRemove.focus();
  }

  if (books.length === 0) return <BookPickerNotice>{t("emptySelected")}</BookPickerNotice>;

  return (
    <ul className="flex flex-col gap-1 p-2">
      {books.map((book) => {
        const edition = editionById.get(book.id) ?? "";

        return (
          <li
            className="flex items-center gap-3 rounded-lg border border-transparent p-2"
            key={book.id}
          >
            <BookThumb book={book} />
            <BookPickerCaption book={book} edition={edition} />
            <button
              aria-label={t("removeSelected", { name: bookPickerName({ book, edition }) })}
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:size-7"
              onClick={(event) => removeAndMoveFocus({ book, event })}
              type="button"
            >
              <UiIcon name="x" size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function authorNames(book: BookView): string {
  return book.authors.map((author) => author.name).join(", ");
}

function BookPickerCaption({ book, edition }: NamedEdition) {
  const authors = authorNames(book);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-sm font-medium break-words text-ink">{book.title}</span>
      {authors === "" ? null : (
        <span className="text-xs break-words text-muted-foreground">{authors}</span>
      )}
      {edition === "" ? null : (
        <span className="text-xs break-words text-muted-foreground">{edition}</span>
      )}
    </div>
  );
}

function bookPickerName({ book, edition }: NamedEdition): string {
  return [book.title, authorNames(book), edition].filter((part) => part !== "").join(", ");
}
