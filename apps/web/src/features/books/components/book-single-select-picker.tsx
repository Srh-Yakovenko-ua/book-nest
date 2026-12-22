"use client";

import type { BookView, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useState } from "react";

import type { BrowsedOptions, SingleSelectPickerLabels } from "@/components/single-select-picker";

import { BookThumb } from "@/components/book-thumb";
import { SingleSelectPicker } from "@/components/single-select-picker";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { toContentRequest } from "@/lib/content-state";
import { BooksControllerListSort } from "@/shared/api/generated/model";

import type { BookSelectOption } from "../model/book-select-option";
import type { LibraryListParams } from "../model/library-query";

import { LIBRARY_BOOKS_RETENTION, useLibraryBooks } from "../api/use-books";
import { booksSharingIdentity } from "../model/book-edition";
import { libraryListParams } from "../model/library-query";
import { useBookEdition } from "../model/use-book-edition";
import { BookSingleSelectValue } from "./book-single-select-value";

const BOOK_SINGLE_SELECT_PICKER = {
  pageSize: 20,
  searchDebounceMs: 250,
} as const;

export type BookSingleSelectPickerLabels = SingleSelectPickerLabels;

type BookSingleSelectPickerProps = {
  baseParams?: Partial<LibraryListParams>;
  blockedReason?: (book: BookView) => Nullable<string>;
  describedBy?: string;
  disabled?: boolean;
  excludedBookIds?: readonly string[];
  id: string;
  invalid?: boolean;
  isOffered?: (book: BookView) => boolean;
  labelledBy: string;
  labels: BookSingleSelectPickerLabels;
  onChange: (book: BookView) => void;
  onClear?: () => void;
  onReselect?: (book: BookView) => void;
  ref?: Ref<HTMLInputElement>;
  renderBrowseNotice?: (options: BrowsedOptions) => ReactNode;
  required?: boolean;
  value: Nullable<BookSelectOption>;
};

type PickedEdition = {
  bookId: string;
  edition: string;
};

export function BookSingleSelectPicker({
  baseParams,
  blockedReason,
  describedBy,
  disabled,
  excludedBookIds = [],
  id,
  invalid,
  isOffered = () => true,
  labelledBy,
  labels,
  onChange,
  onClear,
  onReselect,
  ref,
  renderBrowseNotice,
  required,
  value,
}: BookSingleSelectPickerProps) {
  const editionOf = useBookEdition();
  const [search, setSearch] = useState("");
  const [pickedEdition, setPickedEdition] = useState<Nullable<PickedEdition>>(null);
  const debouncedSearch = useDebouncedValue(search, BOOK_SINGLE_SELECT_PICKER.searchDebounceMs);

  const query = useLibraryBooks(searchParams(baseParams, debouncedSearch), {
    retention: LIBRARY_BOOKS_RETENTION.whole,
  });
  const books = query.data?.pages
    .flatMap((page) => page.items)
    .filter((book) => !excludedBookIds.includes(book.id) && isOffered(book));
  const ambiguousIds = booksSharingIdentity(books ?? []);

  function pickBook(book: BookView) {
    setPickedEdition(
      ambiguousIds.has(book.id) ? { bookId: book.id, edition: editionOf(book) } : null,
    );
    onChange(book);
  }

  return (
    <SingleSelectPicker
      appliedSearch={debouncedSearch}
      blockedReason={blockedReason}
      describedBy={describedBy}
      disabled={disabled}
      id={id}
      invalid={invalid}
      labelledBy={labelledBy}
      labels={labels}
      onChange={pickBook}
      onClear={onClear}
      onReselect={onReselect}
      onSearchChange={setSearch}
      ref={ref}
      renderBrowseNotice={renderBrowseNotice}
      renderOption={(book) => (
        <BookSingleSelectOption
          book={book}
          edition={ambiguousIds.has(book.id) ? editionOf(book) : ""}
        />
      )}
      renderValue={({ action, detailsId, value: book }) => (
        <BookSingleSelectValue
          action={action}
          book={book}
          detailsId={detailsId}
          edition={pickedEdition?.bookId === book.id ? pickedEdition.edition : ""}
        />
      )}
      required={required}
      results={{
        fetchNextPage: query.fetchNextPage,
        items: books,
        pageCount: query.data?.pages.length,
        refetch: query.refetch,
        request: toContentRequest(query),
      }}
      search={search}
      staleResultsClassName="[&_[data-slot=book-thumb]]:opacity-40"
      value={value}
    />
  );
}

function BookSingleSelectOption({ book, edition }: { book: BookView; edition: string }) {
  return (
    <>
      <BookThumb book={book} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium break-words text-ink">{book.title}</span>
        <span className="text-xs break-words text-muted-foreground">
          {book.authors.map((author) => author.name).join(", ")}
        </span>
        {edition === "" ? null : (
          <span className="text-xs break-words text-muted-foreground">{edition}</span>
        )}
      </span>
    </>
  );
}

function searchParams(
  baseParams: Partial<LibraryListParams> | undefined,
  search: string,
): LibraryListParams {
  const q = search.trim();

  return libraryListParams({
    pageSize: BOOK_SINGLE_SELECT_PICKER.pageSize,
    sort: BooksControllerListSort.title_asc,
    ...baseParams,
    ...(q === "" ? {} : { q }),
  });
}
