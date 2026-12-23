import type { NewSeriesInput, SeriesView, UpdateSeriesInput } from "@app/shared";

import { BOOK_AUTHORS_MAX, NewSeriesInputSchema } from "@app/shared";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";

import type { AuthorSelection } from "./create-book-form";

import { authorSelectionKey, authorSelectionToReference } from "./create-book-form";

const SERIES_FIELDS = NewSeriesInputSchema.shape;

export const SERIES_FORM_LIMITS = {
  nameMax: 120,
  totalBooksMax: 999,
  totalBooksMin: 1,
} as const;

const AuthorSelectionSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), kind: z.literal("catalog"), name: z.string() }),
  z.object({ kind: z.literal("custom"), name: z.string() }),
]);

export const SeriesFormSchema = z.object({
  authors: z.array(AuthorSelectionSchema).max(BOOK_AUTHORS_MAX),
  description: SERIES_FIELDS.description.unwrap(),
  genres: SERIES_FIELDS.genres.unwrap(),
  name: SERIES_FIELDS.name,
  status: SERIES_FIELDS.status.unwrap(),
  totalBooks: SERIES_FIELDS.totalBooks,
});

export type SeriesFormInput = z.input<typeof SeriesFormSchema>;

export type SeriesFormValues = z.output<typeof SeriesFormSchema>;

export function newSeriesFormDefaults({
  authors = [],
  name = "",
}: { authors?: AuthorSelection[]; name?: string } = {}): SeriesFormInput {
  return {
    authors,
    description: "",
    genres: [],
    name,
    status: "unknown",
    totalBooks: undefined,
  };
}

export function seriesFormDefaults(
  series: Pick<SeriesView, "authors" | "description" | "genres" | "name" | "status" | "totalBooks">,
): SeriesFormInput {
  return {
    authors: series.authors.map(({ id, name }) => ({ id, kind: "catalog", name })),
    description: series.description ?? "",
    genres: series.genres,
    name: series.name,
    status: series.status,
    totalBooks: series.totalBooks ?? undefined,
  };
}

export function seriesFormPatch({
  baseline,
  current,
}: {
  baseline: SeriesFormInput;
  current: SeriesFormInput;
}): null | UpdateSeriesInput {
  const saved = canonicalSeriesForm(baseline);
  const next = canonicalSeriesForm(current);
  const patch: UpdateSeriesInput = {
    ...(isSameSet(saved.authors.map(authorSelectionKey), next.authors.map(authorSelectionKey))
      ? {}
      : { authors: next.authors.map(authorSelectionToReference) }),
    ...(next.description === saved.description
      ? {}
      : { description: emptyToNull(next.description) }),
    ...(isSameSet(saved.genres, next.genres) ? {} : { genres: next.genres }),
    ...(next.name === saved.name ? {} : { name: next.name }),
    ...(next.status === saved.status ? {} : { status: next.status }),
    ...(next.totalBooks === saved.totalBooks ? {} : { totalBooks: next.totalBooks ?? null }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toNewSeriesInput(values: SeriesFormValues): NewSeriesInput {
  const description = values.description.trim();
  return {
    authors: values.authors.map(authorSelectionToReference),
    genres: values.genres,
    name: values.name,
    status: values.status,
    ...(description === "" ? {} : { description }),
    ...(values.totalBooks === undefined ? {} : { totalBooks: values.totalBooks }),
  };
}

function canonicalSeriesForm(values: SeriesFormInput): SeriesFormInput {
  const description = SeriesFormSchema.shape.description.safeParse(values.description);
  const name = SeriesFormSchema.shape.name.safeParse(values.name);
  return {
    ...values,
    description: (description.success ? description.data : values.description).trim(),
    name: name.success ? name.data : values.name.trim(),
  };
}

function isSameSet(left: readonly string[], right: readonly string[]): boolean {
  const leftKeys = new Set(left);
  const rightKeys = new Set(right);
  return leftKeys.size === rightKeys.size && [...leftKeys].every((key) => rightKeys.has(key));
}
