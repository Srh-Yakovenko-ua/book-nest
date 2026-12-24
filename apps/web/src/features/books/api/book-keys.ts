import type { BulkStatusPreviewInput, Nullable } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { hashKey } from "@tanstack/react-query";
import { z } from "zod";

import type { QueryKeyMatcher } from "@/lib/query-keys";
import type {
  BookReadingControllerGetReadingHistoryParams,
  BooksControllerFacetsParams,
  BooksControllerListParams,
  BooksControllerQuickCountsParams,
} from "@/shared/api/generated/model";

import { canonicalIdSet, matchesAnyKeyPrefix, matchesApiRoot } from "@/lib/query-keys";

import type {
  LibraryListParams,
  LibraryPublisherContext,
  LibraryScope,
} from "../model/library-query";
import type { LibraryBooksRetention } from "./use-books";

export const BOOKS_ROOT = "/api/books";

const BookFacetsScopeSchema = z.object({
  publisher: z.string().optional(),
  scope: z.string(),
});

const BookTextSearchSchema = z.object({ q: z.string() });

export const bookKeys = {
  chapters: (id: string) => [...bookKeys.detail(id), "chapters"] as const,
  characterFilterOptions: (params: BooksControllerListParams) =>
    [BOOKS_ROOT, "character-filter-options", params] as const,
  deletePreview: (bookIds: readonly string[]) =>
    [BOOKS_ROOT, "delete-preview", canonicalIdSet(bookIds)] as const,
  deliveryHistory: (id: string) => [...bookKeys.detail(id), "deliveries"] as const,
  detail: (id: string) => [BOOKS_ROOT, "detail", id] as const,
  facets: (params: BooksControllerFacetsParams) => [`${BOOKS_ROOT}/facets`, params] as const,
  favoritesSummary: [BOOKS_ROOT, "favorites-summary"] as const,
  list: (params: LibraryListParams, retention: LibraryBooksRetention) =>
    [BOOKS_ROOT, "list", params, retention] as const,
  lists: [BOOKS_ROOT, "list"] as const,
  overview: (scope: LibraryScope, context: LibraryPublisherContext | undefined) =>
    context === undefined
      ? ([BOOKS_ROOT, "overview", scope] as const)
      : ([BOOKS_ROOT, "overview", scope, context] as const),
  purchaseStores: [BOOKS_ROOT, "purchase-stores"] as const,
  quickCounts: (params: BooksControllerQuickCountsParams) =>
    [BOOKS_ROOT, "quick-counts", params] as const,
  readingHistory: (id: string, params: BookReadingControllerGetReadingHistoryParams) =>
    [...bookKeys.readingHistoryScope(id), params] as const,
  readingHistoryScope: (id: string) => [`${BOOKS_ROOT}/${id}/reading-history`] as const,
  root: [BOOKS_ROOT] as const,
  selected: (bookIds: readonly string[]) => [BOOKS_ROOT, "selected", ...bookIds] as const,
  statusPreview: (input: Nullable<BulkStatusPreviewInput>) =>
    [
      BOOKS_ROOT,
      "status-preview",
      input === null ? null : { ...input, bookIds: canonicalIdSet(input.bookIds) },
    ] as const,
  unratedFavorites: [BOOKS_ROOT, "favorites-unrated-preview"] as const,
};

export const matchesBookKey = matchesApiRoot(BOOKS_ROOT);

const matchesBookTotalsKey = matchesAnyKeyPrefix(
  bookKeys.favoritesSummary,
  bookKeys.purchaseStores,
);

const matchesBookCountsKey = matchesAnyKeyPrefix(
  [`${BOOKS_ROOT}/facets`],
  [BOOKS_ROOT, "quick-counts"],
);

export function matchesAnyBookChapters({ queryKey }: { queryKey: QueryKey }): boolean {
  const [, , bookId] = queryKey;
  return typeof bookId === "string" && hashKey(queryKey) === hashKey(bookKeys.chapters(bookId));
}

export function matchesBookDeletePreview(bookIds: readonly string[]): QueryKeyMatcher {
  return ({ queryKey }) => {
    const [root, view, previewedIds] = queryKey;
    if (root !== BOOKS_ROOT || view !== "delete-preview" || !Array.isArray(previewedIds)) {
      return false;
    }
    return bookIds.some((id) => previewedIds.includes(id));
  };
}

export function matchesBookDetail(id: string): QueryKeyMatcher {
  return ({ queryKey }) => isBookDetailKey(queryKey, id);
}

export function matchesPublisherScopedBookKey(publisherId: string): QueryKeyMatcher {
  return (query) =>
    matchesBookKey(query) &&
    query.queryKey.some((part) => carriesPublisherScope({ part, publisherId }));
}

export function matchesTitledBookKey(query: { queryKey: QueryKey }): boolean {
  if (!matchesBookKey(query) || matchesBookTotalsKey(query)) return false;
  if (isBookPartKey(query.queryKey)) return false;
  return !matchesBookCountsKey(query) || query.queryKey.some(carriesTextSearch);
}

export function sharesBookFacetsScope({
  next,
  previous,
}: {
  next: QueryKey;
  previous: QueryKey | undefined;
}): boolean {
  if (previous === undefined) return false;
  if (previous[0] !== next[0]) return false;
  const previousScope = bookFacetsScopeOf(previous);
  const nextScope = bookFacetsScopeOf(next);
  if (previousScope === null || nextScope === null) return false;
  return previousScope.scope === nextScope.scope && previousScope.publisher === nextScope.publisher;
}

function bookFacetsScopeOf(queryKey: QueryKey) {
  const [, params] = queryKey;
  const parsed = BookFacetsScopeSchema.safeParse(params);
  return parsed.success ? parsed.data : null;
}

function carriesPublisherScope({ part, publisherId }: { part: unknown; publisherId: string }) {
  if (typeof part !== "object" || part === null) return false;
  if ("publisherId" in part && part.publisherId === publisherId) return true;
  if (!("publisher" in part)) return false;
  const { publisher } = part;
  return publisher === publisherId || (Array.isArray(publisher) && publisher.includes(publisherId));
}

function carriesTextSearch(part: unknown): boolean {
  return BookTextSearchSchema.safeParse(part).success;
}

function isBookDetailKey(key: QueryKey, id: string): boolean {
  return (
    Array.isArray(key) &&
    key.length === 3 &&
    key[0] === BOOKS_ROOT &&
    key[1] === "detail" &&
    key[2] === id
  );
}

function isBookPartKey([root, view, ...rest]: QueryKey): boolean {
  if (typeof root === "string" && root.endsWith("/reading-history")) return true;
  return root === BOOKS_ROOT && view === "detail" && rest.length > 1;
}
