import type { NoteFilter } from "@app/shared";

import { Prisma } from "../../../generated/prisma/client.js";

export const NOTE_UNMARKED = {
  sql: Prisma.sql`NOT note.is_spoiler`,
  where: { isSpoiler: false },
} as const satisfies { sql: Prisma.Sql; where: Prisma.NoteWhereInput };

export const NOTE_QUICK_FILTER_WHERE: Record<NoteFilter, Prisma.NoteWhereInput> = {
  all: {},
  favorite: { isFavorite: true },
  no_spoiler: NOTE_UNMARKED.where,
  pinned: { isPinned: true },
  with_spoiler: { isSpoiler: true },
};

export const NOTE_QUICK_FILTER_SQL: Record<NoteFilter, Prisma.Sql> = {
  all: Prisma.sql`TRUE`,
  favorite: Prisma.sql`note.is_favorite`,
  no_spoiler: NOTE_UNMARKED.sql,
  pinned: Prisma.sql`note.is_pinned`,
  with_spoiler: Prisma.sql`note.is_spoiler`,
};

export function matchNoteOwnText({
  conditions,
  includeHiddenSearch,
}: {
  conditions: Prisma.NoteWhereInput[];
  includeHiddenSearch: boolean;
}): Prisma.NoteWhereInput {
  return includeHiddenSearch
    ? { OR: conditions }
    : { AND: [NOTE_UNMARKED.where, { OR: conditions }] };
}

export function matchNoteOwnTextSql({
  condition,
  includeHiddenSearch,
}: {
  condition: Prisma.Sql;
  includeHiddenSearch: boolean;
}): Prisma.Sql {
  return includeHiddenSearch ? condition : Prisma.sql`(${NOTE_UNMARKED.sql} AND ${condition})`;
}
