"use client";

import type { NoteBookPreview, Nullable } from "@app/shared";

import { NOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { Controller } from "react-hook-form";

import { PickerNoEntities } from "@/components/picker-no-entities";
import { SuggestionCombobox } from "@/components/suggestion-combobox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBookChapters } from "@/features/books/api/use-book-chapters";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { BookSingleSelectValue } from "@/features/books/components/book-single-select-value";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";

import type { NoteFormControl, NoteFormErrors } from "../model/note-form-schema";

import { bookSelectOptionFromPreview, noteEntityRefFromBook } from "../model/note-entity-options";
import { NOTES_ENTITY_START_HREF } from "../model/notes-archive-config";
import { NOTE_FORM_FIELD_IDS } from "./note-form-field-ids";

export function BookNoteChoiceField({
  books,
  control,
  error,
  onBookChanged,
}: {
  books: readonly NoteBookPreview[];
  control: NoteFormControl;
  error: NoteFormErrors["entity"];
  onBookChanged: () => void;
}) {
  const t = useTranslations("notes.form.bookPicker");

  return (
    <Controller
      control={control}
      name="entity"
      render={({ field }) => {
        const currentId = field.value?.type === "book" ? field.value.book.id : null;
        return (
          <Select
            onValueChange={(bookId) => {
              const book = books.find(({ id }) => id === bookId);
              if (book === undefined || book.id === currentId) return;
              field.onChange({ book, type: "book" });
              if (currentId !== null) onBookChanged();
            }}
            value={currentId ?? ""}
          >
            <SelectTrigger
              aria-describedby={error === undefined ? undefined : NOTE_FORM_FIELD_IDS.entityError}
              aria-invalid={error !== undefined}
              aria-labelledby={NOTE_FORM_FIELD_IDS.entityLabel}
              className="h-10 w-full"
              id={NOTE_FORM_FIELD_IDS.entity}
              onBlur={field.onBlur}
              ref={field.ref}
            >
              <SelectValue placeholder={t("choose")} />
            </SelectTrigger>
            <SelectContent>
              {books.map((book) => (
                <SelectItem key={book.id} value={book.id}>
                  <span className="min-w-0 wrap-anywhere">{book.title}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }}
    />
  );
}

export function BookNoteLinkedEntity({ book }: { book: NoteBookPreview }) {
  return <BookSingleSelectValue book={bookSelectOptionFromPreview(book)} className="py-1.5" />;
}

export function BookNoteLocationFields({
  bookId,
  control,
  errors,
  pageMax,
}: {
  bookId: Nullable<string>;
  control: NoteFormControl;
  errors: NoteFormErrors;
  pageMax: number;
}) {
  const t = useTranslations("notes.form");
  const chaptersQuery = useBookChapters(bookId, { enabled: true });

  return (
    <div className="flex flex-col gap-3.5 sm:flex-row sm:gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Label className="flex-wrap" htmlFor={NOTE_FORM_FIELD_IDS.chapter}>
          {t("chapter")}{" "}
          <span className="text-xs font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Controller
          control={control}
          name="chapter"
          render={({ field }) => (
            <SuggestionCombobox
              describedBy={errors.chapter ? NOTE_FORM_FIELD_IDS.chapterError : undefined}
              id={NOTE_FORM_FIELD_IDS.chapter}
              invalid={errors.chapter !== undefined}
              maxLength={NOTE_INPUT_LIMITS.chapterMax}
              onChange={field.onChange}
              options={chaptersQuery.data ?? []}
              placeholder={t("chapterPlaceholder")}
              value={field.value}
            />
          )}
        />
        <FieldError error={errors.chapter} id={NOTE_FORM_FIELD_IDS.chapterError} />
      </div>

      <div className="flex min-w-0 flex-col gap-2 sm:w-44">
        <Label className="flex-wrap" htmlFor={NOTE_FORM_FIELD_IDS.page}>
          {t("page")}{" "}
          <span className="text-xs font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Controller
          control={control}
          name="page"
          render={({ field }) => (
            <Input
              aria-describedby={errors.page ? NOTE_FORM_FIELD_IDS.pageError : undefined}
              aria-invalid={errors.page !== undefined}
              autoComplete="off"
              className="h-10"
              id={NOTE_FORM_FIELD_IDS.page}
              inputMode="numeric"
              max={pageMax}
              min={1}
              onBlur={field.onBlur}
              onChange={(event) =>
                field.onChange(event.target.value === "" ? null : Number(event.target.value))
              }
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              placeholder={t("pagePlaceholder")}
              ref={field.ref}
              step={1}
              type="number"
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={errors.page} id={NOTE_FORM_FIELD_IDS.pageError} />
      </div>
    </div>
  );
}

export function BookNotePickerField({
  control,
  error,
  onBookChanged,
}: {
  control: NoteFormControl;
  error: NoteFormErrors["entity"];
  onBookChanged: () => void;
}) {
  const t = useTranslations("notes.form.bookPicker");
  const tBooks = useTranslations("books");
  const library = useLibraryPresence();

  if (library.kind === "ready" && library.total === 0) {
    return (
      <PickerNoEntities
        action={{
          href: NOTES_ENTITY_START_HREF.books,
          icon: "plus",
          label: tBooks("firstBook.cta"),
        }}
        message={t("empty")}
      />
    );
  }

  return (
    <Controller
      control={control}
      name="entity"
      render={({ field }) => (
        <BookSingleSelectPicker
          describedBy={error === undefined ? undefined : NOTE_FORM_FIELD_IDS.entityError}
          id={NOTE_FORM_FIELD_IDS.entity}
          invalid={error !== undefined}
          labelledBy={NOTE_FORM_FIELD_IDS.entityLabel}
          labels={{
            change: t("change"),
            collapse: t("collapse"),
            empty: t("empty"),
            loadError: t("loadError"),
            loading: t("loading"),
            loadMoreError: t("loadMoreError"),
            noMatch: t("noMatch"),
            results: t("results"),
            resultsCount: (count) => t("resultsCount", { count }),
            retry: t("retry"),
            search: t("search"),
          }}
          onChange={(book) => {
            const previousId = field.value?.type === "book" ? field.value.book.id : null;
            field.onChange(noteEntityRefFromBook(book));
            if (previousId !== null && previousId !== book.id) onBookChanged();
          }}
          ref={field.ref}
          required
          value={
            field.value?.type === "book" ? bookSelectOptionFromPreview(field.value.book) : null
          }
        />
      )}
    />
  );
}
