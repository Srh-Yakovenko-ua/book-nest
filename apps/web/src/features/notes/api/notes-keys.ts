import type { QueryKey } from "@tanstack/react-query";

import { z } from "zod";

import { matchesAnyKeyPrefix, matchesApiRoot } from "@/lib/query-keys";

import type { NotesArchiveScope } from "../model/notes-archive-config";
import type {
  NotesDatasetParams,
  NotesFixedScope,
  NotesListParams,
} from "../model/notes-archive-query";

export type NotesArchivePart = "facets" | "list" | "overview" | "preview" | "summary";

export type NotesCharacterPreviewScope = Pick<NotesFixedScope, "contextCharacterId">;

const NOTES_ROOT = "/api/notes";

export const matchesNotesKey = matchesApiRoot(NOTES_ROOT);
const NOTES_ARCHIVE = "archive";
const NOTES_BOOK = "book";
const NOTES_KEY_PARAMS_INDEX = 4;

const NotesReadScopeSchema = z.object({
  contextBookId: z.string().optional(),
  contextCharacterId: z.string().optional(),
  includeHiddenSearch: z.literal(true).optional(),
});

export function matchesNotesReaderContextKey(query: { queryKey: QueryKey }): boolean {
  const matchesAutomaticContext = matchesAnyKeyPrefix(
    archivePart("books", "overview"),
    archivePart("books", "preview"),
    archivePart("series", "overview"),
  );
  if (matchesAutomaticContext(query)) return true;
  if (!matchesNotesKey(query)) return false;
  const scope = notesReadScopeOf(query.queryKey);
  return scope?.contextCharacterId !== undefined && scope.contextBookId === undefined;
}

export function sharesNotesReadScope({
  next,
  previous,
}: {
  next: QueryKey;
  previous: QueryKey | undefined;
}): boolean {
  if (previous === undefined) return false;
  const previousScope = notesReadScopeOf(previous);
  const nextScope = notesReadScopeOf(next);
  if (previousScope === null || nextScope === null) return false;
  return (
    previousScope.contextCharacterId === nextScope.contextCharacterId &&
    previousScope.contextBookId === nextScope.contextBookId &&
    previousScope.includeHiddenSearch === nextScope.includeHiddenSearch
  );
}

function archivePart<TPart extends NotesArchivePart>(scope: NotesArchiveScope, part: TPart) {
  return [NOTES_ROOT, NOTES_ARCHIVE, scope, part] as const;
}

function canonicalDatasetParams<TParams extends NotesDatasetParams>(params: TParams): TParams {
  return params.character === undefined
    ? params
    : { ...params, character: [...params.character].sort() };
}

function notesReadScopeOf(queryKey: QueryKey) {
  const parsed = NotesReadScopeSchema.safeParse(queryKey[NOTES_KEY_PARAMS_INDEX]);
  return parsed.success ? parsed.data : null;
}

export const notesKeys = {
  archiveFacets: (scope: NotesArchiveScope, params: NotesDatasetParams) =>
    [...archivePart(scope, "facets"), canonicalDatasetParams(params)] as const,
  archiveList: (params: NotesListParams) =>
    [...archivePart(params.scope, "list"), canonicalDatasetParams(params)] as const,
  archivePart,
  archiveSummary: (scope: NotesArchiveScope) => archivePart(scope, "summary"),
  bookOverview: () => archivePart("books", "overview"),
  byBook: (bookId: string) => [NOTES_ROOT, NOTES_BOOK, bookId] as const,
  byBookScope: () => [NOTES_ROOT, NOTES_BOOK] as const,
  bySeries: (seriesId: string) => [NOTES_ROOT, "series", seriesId] as const,
  characterPreview: (scope: NotesCharacterPreviewScope) =>
    [...archivePart("books", "preview"), scope] as const,
  seriesOverview: (series: readonly string[]) =>
    [...archivePart("series", "overview"), { series }] as const,
};
