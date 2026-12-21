import type { NoteFilter, NoteView } from "@app/shared";

import { BookNoteSortSchema, NoteFilterSchema } from "@app/shared";
import { z } from "zod";

import { linkedCharacterIds } from "./note-characters";

type NoteField = keyof NoteView;

type NoteListParams = z.infer<typeof NoteListParamsSchema>;

const NoteListParamsSchema = z.object({
  category: z.array(z.string()).default([]),
  character: z.array(z.string()).default([]),
  contextCharacterId: z.string().optional(),
  customCategory: z.array(z.string()).default([]),
  filter: NoteFilterSchema.optional(),
  hasChapter: z.boolean().optional(),
  hasPage: z.boolean().optional(),
  search: z.string().optional(),
  sort: BookNoteSortSchema.optional(),
});

const FILTER_FIELDS = {
  all: [],
  favorite: ["isFavorite"],
  no_spoiler: ["isSpoiler"],
  pinned: ["isPinned"],
  with_spoiler: ["isSpoiler"],
} as const satisfies Record<NoteFilter, readonly NoteField[]>;

const SORT_FIELDS = {
  author: [],
  newest: [],
  oldest: [],
  page: ["page"],
  pinned_first: ["isPinned"],
  recently_updated: ["updatedAt"],
  title: [],
} as const satisfies Record<z.infer<typeof BookNoteSortSchema>, readonly NoteField[]>;

const CRITERIA_FIELDS = {
  category: ["category", "customCategory", "isSpoiler"],
  hasChapter: ["chapter", "isSpoiler"],
  hasPage: ["page"],
  search: ["chapter", "customCategory", "isSpoiler", "page", "text", "title"],
} as const satisfies Record<string, readonly NoteField[]>;

export function resolveCachedNote({
  cached,
  params,
  updated,
}: {
  cached: NoteView;
  params: unknown;
  updated: NoteView;
}): NoteView {
  const becameSpoiler = updated.isSpoiler && !cached.isSpoiler;
  if (becameSpoiler) return updated;

  const parsed = NoteListParamsSchema.safeParse(params ?? {});
  if (!parsed.success) return cached;

  const mayMove =
    !keepsNoteInCharacterScope(parsed.data, updated) ||
    placementFields(parsed.data).some((field) => cached[field] !== updated[field]);
  return mayMove ? cached : updated;
}

function keepsNoteInCharacterScope(
  { character, contextCharacterId }: NoteListParams,
  note: NoteView,
): boolean {
  const linkedIds = new Set(linkedCharacterIds(note));
  if (contextCharacterId !== undefined && !linkedIds.has(contextCharacterId)) return false;
  if (character.length === 0) return true;
  return !note.isSpoiler && character.some((characterId) => linkedIds.has(characterId));
}

function placementFields({
  category,
  customCategory,
  filter,
  hasChapter,
  hasPage,
  search = "",
  sort,
}: NoteListParams): readonly NoteField[] {
  return [
    ...(category.length + customCategory.length > 0 ? CRITERIA_FIELDS.category : []),
    ...(filter === undefined ? [] : FILTER_FIELDS[filter]),
    ...(hasChapter === undefined ? [] : CRITERIA_FIELDS.hasChapter),
    ...(hasPage === undefined ? [] : CRITERIA_FIELDS.hasPage),
    ...(search.trim() === "" ? [] : CRITERIA_FIELDS.search),
    ...(sort === undefined ? [] : SORT_FIELDS[sort]),
  ];
}
