"use client";

import type { Nullable, SeriesBookView } from "@app/shared";

import { UNREAD_READING_STATUSES } from "@app/shared";
import { useQueryState } from "nuqs";
import { useState } from "react";

import { useSeriesDefaultReadingContext } from "../api/use-series-default-reading-context";
import { findSeriesBook, SERIES_CHARACTERS_QUERY } from "./series-characters-query";

type SeriesCharactersContext =
  | { access: SeriesContextAccess; book: SeriesBookView; kind: "ready" }
  | { book: SeriesBookView; kind: "locked" }
  | { kind: "choose" }
  | { kind: "empty" }
  | { kind: "error"; retry: () => void }
  | { kind: "pending" };

type SeriesContextAccess = "eligible" | "opened";

type SeriesContextChoice = {
  cancelOpening: () => void;
  confirmOpening: () => void;
  opening: Nullable<SeriesBookView>;
  requestOpening: (book: SeriesBookView) => void;
  returnToProtected: () => void;
  select: (bookId: string) => void;
  selectedBookId: Nullable<string>;
};

export function useSeriesCharactersContext({
  books,
  seriesId,
}: {
  books: readonly SeriesBookView[];
  seriesId: string;
}): { choice: SeriesContextChoice; context: SeriesCharactersContext } {
  const [selectedBookId, setSelectedBookId] = useQueryState(
    SERIES_CHARACTERS_QUERY.contextBook.urlKey,
    SERIES_CHARACTERS_QUERY.contextBook.parser,
  );
  const [openedBookId, setOpenedBookId] = useState<Nullable<string>>(null);
  const [openingBookId, setOpeningBookId] = useState<Nullable<string>>(null);
  if (openedBookId !== null && openedBookId !== selectedBookId) setOpenedBookId(null);

  const selectedBook = findSeriesBook({ bookId: selectedBookId, books });
  const defaultContext = useSeriesDefaultReadingContext({
    enabled: books.length > 0 && selectedBook === null,
    seriesId,
  });
  const defaultBook =
    defaultContext.data === undefined
      ? null
      : findSeriesBook({ bookId: defaultContext.data.contextBookId, books });

  function select(bookId: string) {
    const book = findSeriesBook({ bookId, books });
    if (book === null) return;
    if (needsWiderConsent(book)) {
      setOpeningBookId(book.id);
      return;
    }
    void setSelectedBookId(book.id);
  }

  function confirmOpening() {
    if (openingBookId === null) return;
    setOpenedBookId(openingBookId);
    setOpeningBookId(null);
    void setSelectedBookId(openingBookId);
  }

  function returnToProtected() {
    setOpenedBookId(null);
    setOpeningBookId(null);
    void setSelectedBookId(null);
  }

  function selectedContextOf(book: SeriesBookView): SeriesCharactersContext {
    if (!needsWiderConsent(book)) return { access: "eligible", book, kind: "ready" };
    return openedBookId === book.id
      ? { access: "opened", book, kind: "ready" }
      : { book, kind: "locked" };
  }

  function contextOf(): SeriesCharactersContext {
    if (books.length === 0) return { kind: "empty" };
    if (selectedBook !== null) return selectedContextOf(selectedBook);
    if (defaultContext.data !== undefined) {
      return defaultBook === null
        ? { kind: "choose" }
        : { access: "eligible", book: defaultBook, kind: "ready" };
    }
    if (defaultContext.isError && !defaultContext.isFetching) {
      return { kind: "error", retry: () => void defaultContext.refetch() };
    }
    return { kind: "pending" };
  }

  return {
    choice: {
      cancelOpening: () => setOpeningBookId(null),
      confirmOpening,
      opening: findSeriesBook({ bookId: openingBookId, books }),
      requestOpening: (book) => setOpeningBookId(book.id),
      returnToProtected,
      select,
      selectedBookId: selectedBook?.id ?? defaultBook?.id ?? null,
    },
    context: contextOf(),
  };
}

function needsWiderConsent(book: SeriesBookView): boolean {
  return UNREAD_READING_STATUSES.some((status) => status === book.readingStatus);
}
