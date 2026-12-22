import type { SeriesView } from "@app/shared";

import type { AuthorSelection, SeriesSelection } from "./create-book-form";

import { authorSelectionKey } from "./create-book-form";

export type ExistingSeriesSelection = Extract<SeriesSelection, { kind: "existing" }>;

export const SERIES_GONE_ERROR = "seriesGone";

type AuthorSets = {
  bookAuthors: readonly AuthorSelection[];
  seriesAuthors: readonly AuthorSelection[];
};

export function areAuthorsDerivedFromSeries({ bookAuthors, seriesAuthors }: AuthorSets): boolean {
  return seriesAuthors.length > 0 && hasSameAuthors({ bookAuthors, seriesAuthors });
}

export function hasSeriesAuthorsConflict({ bookAuthors, seriesAuthors }: AuthorSets): boolean {
  if (bookAuthors.length === 0 || seriesAuthors.length === 0) return false;
  return !hasSameAuthors({ bookAuthors, seriesAuthors });
}

export function toExistingSeriesSelection(
  series: Pick<
    SeriesView,
    "authors" | "commonGenres" | "dominantPublisher" | "genres" | "id" | "name" | "totalBooks"
  >,
): ExistingSeriesSelection {
  return {
    authors: series.authors.map((author) => ({
      id: author.id,
      kind: "catalog",
      name: author.name,
    })),
    commonGenres: series.commonGenres,
    dominantPublisher: series.dominantPublisher,
    genres: series.genres,
    id: series.id,
    kind: "existing",
    name: series.name,
    totalBooks: series.totalBooks ?? undefined,
  };
}

function hasSameAuthors({ bookAuthors, seriesAuthors }: AuthorSets): boolean {
  const bookKeys = new Set(bookAuthors.map(authorSelectionKey));
  const seriesKeys = new Set(seriesAuthors.map(authorSelectionKey));
  return bookKeys.size === seriesKeys.size && [...bookKeys].every((key) => seriesKeys.has(key));
}
