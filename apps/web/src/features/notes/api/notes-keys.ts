import { matchesApiRoot } from "@/lib/query-keys";

import type { NotesArchiveScope } from "../model/notes-archive-config";
import type {
  NotesDatasetParams,
  NotesFixedScope,
  NotesListParams,
} from "../model/notes-archive-query";

export type NotesArchivePart = "facets" | "list" | "overview" | "preview" | "summary";

export type NotesCharacterPreviewScope = Partial<Pick<NotesFixedScope, "contextBookId">> &
  Pick<NotesFixedScope, "contextCharacterId">;

const NOTES_ROOT = "/api/notes";

export const matchesNotesKey = matchesApiRoot(NOTES_ROOT);
const NOTES_ARCHIVE = "archive";
const NOTES_BOOK = "book";

function archivePart<TPart extends NotesArchivePart>(scope: NotesArchiveScope, part: TPart) {
  return [NOTES_ROOT, NOTES_ARCHIVE, scope, part] as const;
}

function canonicalDatasetParams<TParams extends NotesDatasetParams>(params: TParams): TParams {
  return params.character === undefined
    ? params
    : { ...params, character: [...params.character].sort() };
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
