"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

export function useBookEdition(): (book: BookView) => string {
  const t = useTranslations("books.details");

  function seriesPlace({ partNumber, series }: BookView): Nullable<string> {
    if (series === null) return null;
    if (partNumber === null) return series.name;
    return t("seriesPartWithNumber", { number: partNumber, series: series.name });
  }

  return (book) =>
    [book.publicationYear, book.publisher?.name, seriesPlace(book)]
      .filter((detail) => detail !== null && detail !== undefined)
      .join(" · ");
}
