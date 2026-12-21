import type {
  CharacterRelationshipListQuery,
  CharacterRelationshipListSort,
  Nullable,
  RelationshipBookStateStatus,
  RelationshipCategory,
} from "@app/shared";

import { RelationshipCategorySchema } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type {
  ReaderBook,
  ReaderBookPosition,
  ReaderScope,
} from "../domain/relationship-reader-projection.js";

import { assertNever } from "../../../core/assert-never.js";
import { ilikeContains } from "../../../core/database/like-pattern.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { ACTIVE_PARTICIPANTS_SCOPE } from "./character-relationships.repository.js";

export type BookRelationshipCounts = {
  bookId: string;
  categoryCountRows: RelationshipCategoryCountRow[];
  groupCount: number;
  relationshipCount: number;
};

export type RelationshipCategoryCountRow = {
  category: Nullable<RelationshipCategory>;
  count: number;
};

export type RelationshipGroupIds = {
  counterpartId: string;
  relationshipIds: string[];
};

export type RelationshipGroupsSearchInput = Omit<RelationshipListSearchInput, "characterFocus"> & {
  characterFocus: RelationshipListCharacterFocus;
};

export type RelationshipGroupsSearchResult = {
  categoryCountRows: RelationshipCategoryCountRow[];
  groupCount: number;
  groups: RelationshipGroupIds[];
  relationshipCount: number;
};

export type RelationshipListCharacterFocus = {
  characterId: string;
  otherCharacterId: Nullable<string>;
};

export type RelationshipListFilters = Pick<
  CharacterRelationshipListQuery,
  "bookId" | "categories" | "isCanonical" | "q" | "relationshipTypes" | "statuses"
>;

export type RelationshipListItemRow = Prisma.CharacterRelationshipGetPayload<{
  include: typeof listItemInclude;
}>;

export type RelationshipListSearchInput = {
  characterFocus: Nullable<RelationshipListCharacterFocus>;
  filters: RelationshipListFilters;
  narrowingBooks: Nullable<ReaderBook[]>;
  readerBooks: ReaderBook[];
  scope: ReaderScope;
  skip: number;
  sort: CharacterRelationshipListSort;
  take: number;
  userId: string;
};

export type RelationshipListSearchResult = {
  ids: string[];
  totalCount: number;
};

type BookCountsInput = {
  characterId: string;
  readerBooks: ReaderBook[];
  userId: string;
};

type CandidateQueryInput = Omit<RelationshipListSearchInput, "skip" | "sort" | "take">;

type ContentMarkerColumns = {
  audioSeconds: Prisma.Sql;
  chapter: Prisma.Sql;
  page: Prisma.Sql;
};

type EdgeScopeInput = Pick<CandidateQueryInput, "characterFocus" | "userId">;

type ReaderUnits = {
  audioSeconds: Nullable<number>;
  chapter: Nullable<number>;
  page: Nullable<number>;
};

const readerParticipantSelect = {
  avatarMedia: true,
  gender: true,
  id: true,
  name: true,
} satisfies Prisma.CharacterSelect;

const listItemInclude = {
  bookStates: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  sourceCharacter: { select: readerParticipantSelect },
  targetCharacter: { select: readerParticipantSelect },
} satisfies Prisma.CharacterRelationshipInclude;

const READER_POSITION_KIND = {
  finished: "finished",
  position: "position",
} as const satisfies Record<string, ReaderBookPosition["kind"]>;

const ENDED_STATUS = "ended" satisfies RelationshipBookStateStatus;

const NO_READER_UNITS: ReaderUnits = { audioSeconds: null, chapter: null, page: null };

const IdRowSchema = z.object({ id: z.string() });

const CountRowSchema = z.object({ count: z.number() });

const CategoryCountRowSchema = z.object({
  category: RelationshipCategorySchema.nullable(),
  count: z.number(),
});

const GroupCountRowSchema = z.object({ groupCount: z.number(), relationshipCount: z.number() });

const BookCategoryCountRowSchema = CategoryCountRowSchema.extend({ bookId: z.string() });

const BookGroupCountRowSchema = GroupCountRowSchema.extend({ bookId: z.string() });

const GroupEdgeRowSchema = z.object({ counterpartId: z.string(), id: z.string() });

const INTRODUCTION_MARKER: ContentMarkerColumns = {
  audioSeconds: Prisma.sql`st.introduced_audio_seconds`,
  chapter: Prisma.sql`st.introduced_chapter`,
  page: Prisma.sql`st.introduced_page`,
};

const END_MARKER: ContentMarkerColumns = {
  audioSeconds: Prisma.sql`st.ended_audio_seconds`,
  chapter: Prisma.sql`st.ended_chapter`,
  page: Prisma.sql`st.ended_page`,
};

const FULLY_UNMASKED_STATE = Prisma.sql`
  gated.permitted
  AND gated.end_reached
  AND NOT gated.is_type_spoiler
  AND NOT gated.is_description_spoiler
`;

const PARTICIPANTS_JOIN = Prisma.sql`
  JOIN characters source_character
    ON source_character.id = rel.source_character_id AND source_character.deleted_at IS NULL
  JOIN characters target_character
    ON target_character.id = rel.target_character_id AND target_character.deleted_at IS NULL
`;

const CANDIDATE_ORDER_BY: Record<CharacterRelationshipListSort, Prisma.Sql> = {
  name_asc: Prisma.sql`primary_name ASC, secondary_name ASC, id ASC`,
  name_desc: Prisma.sql`primary_name DESC, secondary_name DESC, id ASC`,
  newest: Prisma.sql`created_at DESC, id ASC`,
  recently_updated: Prisma.sql`visible_changed_at DESC, id ASC`,
};

const GROUP_ORDER_BY: Record<CharacterRelationshipListSort, Prisma.Sql> = {
  name_asc: Prisma.sql`name ASC, counterpart_id ASC`,
  name_desc: Prisma.sql`name DESC, counterpart_id ASC`,
  newest: Prisma.sql`last_created DESC, counterpart_id ASC`,
  recently_updated: Prisma.sql`last_changed DESC, counterpart_id ASC`,
};

const EDGES_WITHIN_GROUP_ORDER_BY = Prisma.sql`
  array_position(${RelationshipCategorySchema.options}::text[], matching.category) ASC NULLS LAST,
  matching.created_at ASC,
  matching.id ASC
`;

@Injectable()
export class CharacterRelationshipsListRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countVisibleByBook(input: BookCountsInput): Promise<BookRelationshipCounts[]> {
    if (input.readerBooks.length === 0) {
      return [];
    }
    const bookEdges = buildBookEdgesQuery(input);
    const [countRows, categoryCountRows] = await Promise.all([
      this.prisma.$queryRaw(Prisma.sql`
        ${bookEdges}
        SELECT
          book_id AS "bookId",
          (count(DISTINCT counterpart_id))::int AS "groupCount",
          (count(*))::int AS "relationshipCount"
        FROM book_edges
        GROUP BY book_id
      `),
      this.prisma.$queryRaw(Prisma.sql`
        ${bookEdges}
        SELECT book_id AS "bookId", category, (count(*))::int AS "count"
        FROM book_edges
        GROUP BY book_id, category
      `),
    ]);
    return assembleBookCounts({
      categoryRows: z.array(BookCategoryCountRowSchema).parse(categoryCountRows),
      countRows: z.array(BookGroupCountRowSchema).parse(countRows),
    });
  }

  findReaderRelationships({
    ids,
    userId,
  }: {
    ids: string[];
    userId: string;
  }): Promise<RelationshipListItemRow[]> {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.characterRelationship.findMany({
      include: listItemInclude,
      where: { ...ACTIVE_PARTICIPANTS_SCOPE, id: { in: ids }, userId },
    });
  }

  async listStateBookIdsOfCharacterEdges({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<string[]> {
    const rows = await this.prisma.characterRelationshipBookState.findMany({
      distinct: ["bookId"],
      select: { bookId: true },
      where: {
        relationship: {
          ...ACTIVE_PARTICIPANTS_SCOPE,
          OR: [{ sourceCharacterId: characterId }, { targetCharacterId: characterId }],
          userId,
        },
      },
    });
    return rows.map((row) => row.bookId);
  }

  async searchVisible({
    skip,
    sort,
    take,
    ...input
  }: RelationshipListSearchInput): Promise<RelationshipListSearchResult> {
    const candidates = buildCandidatesQuery(input);
    const where = buildCandidateWhere(input);
    const [countRows, idRows] = await Promise.all([
      this.prisma.$queryRaw(Prisma.sql`
        ${candidates}
        SELECT (count(*))::int AS "count" FROM candidates WHERE ${where}
      `),
      this.prisma.$queryRaw(Prisma.sql`
        ${candidates}
        SELECT id FROM candidates WHERE ${where}
        ORDER BY ${CANDIDATE_ORDER_BY[sort]}
        LIMIT ${take} OFFSET ${skip}
      `),
    ]);
    return {
      ids: z
        .array(IdRowSchema)
        .parse(idRows)
        .map((row) => row.id),
      totalCount: z.array(CountRowSchema).parse(countRows)[0]?.count ?? 0,
    };
  }

  async searchVisibleGroups({
    skip,
    sort,
    take,
    ...input
  }: RelationshipGroupsSearchInput): Promise<RelationshipGroupsSearchResult> {
    const candidates = buildCandidatesQuery(input);
    const where = buildCandidateWhere(input);
    const whereIgnoringCategories = buildCandidateWhere({
      ...input,
      filters: { ...input.filters, categories: undefined },
    });
    const groupOrder = GROUP_ORDER_BY[sort];
    const [countRows, edgeRows, categoryCountRows] = await Promise.all([
      this.prisma.$queryRaw(Prisma.sql`
        ${candidates}
        SELECT
          (count(DISTINCT counterpart_id))::int AS "groupCount",
          (count(*))::int AS "relationshipCount"
        FROM candidates WHERE ${where}
      `),
      this.prisma.$queryRaw(Prisma.sql`
        ${candidates},
        matching AS (
          SELECT id, counterpart_id, primary_name, category, created_at, visible_changed_at
          FROM candidates WHERE ${where}
        ),
        page_groups AS (
          SELECT
            counterpart_id,
            ROW_NUMBER() OVER (ORDER BY ${groupOrder}) AS group_rank
          FROM (
            SELECT
              counterpart_id,
              min(primary_name) AS name,
              max(created_at) AS last_created,
              max(visible_changed_at) AS last_changed
            FROM matching
            GROUP BY counterpart_id
          ) grouped
          ORDER BY ${groupOrder}
          LIMIT ${take} OFFSET ${skip}
        )
        SELECT matching.id, matching.counterpart_id AS "counterpartId"
        FROM page_groups
        JOIN matching ON matching.counterpart_id = page_groups.counterpart_id
        ORDER BY page_groups.group_rank ASC, ${EDGES_WITHIN_GROUP_ORDER_BY}
      `),
      this.prisma.$queryRaw(Prisma.sql`
        ${candidates}
        SELECT category, (count(*))::int AS "count"
        FROM candidates WHERE ${whereIgnoringCategories}
        GROUP BY category
      `),
    ]);
    const totals = z.array(GroupCountRowSchema).parse(countRows)[0];
    return {
      categoryCountRows: z.array(CategoryCountRowSchema).parse(categoryCountRows),
      groupCount: totals?.groupCount ?? 0,
      groups: groupEdgesByCounterpart(z.array(GroupEdgeRowSchema).parse(edgeRows)),
      relationshipCount: totals?.relationshipCount ?? 0,
    };
  }
}

function assembleBookCounts({
  categoryRows,
  countRows,
}: {
  categoryRows: z.infer<typeof BookCategoryCountRowSchema>[];
  countRows: z.infer<typeof BookGroupCountRowSchema>[];
}): BookRelationshipCounts[] {
  return countRows.map(({ bookId, groupCount, relationshipCount }) => ({
    bookId,
    categoryCountRows: categoryRows
      .filter((row) => row.bookId === bookId)
      .map(({ category, count }) => ({ category, count })),
    groupCount,
    relationshipCount,
  }));
}

function buildBookEdgesQuery({ characterId, readerBooks, userId }: BookCountsInput): Prisma.Sql {
  const characterFocus = { characterId, otherCharacterId: null };
  return Prisma.sql`
    WITH ${buildPositionsCte(readerBooks)},
    ${buildGatedCte({ characterFocus, userId })},
    book_edges AS (
      SELECT
        gated.book_id,
        ${participantColumns(characterFocus)},
        ${maskedEdgeColumns(Prisma.sql`gated.is_type_spoiler`)}
      FROM gated
      JOIN character_relationships rel ON rel.id = gated.relationship_id
      ${PARTICIPANTS_JOIN}
      WHERE gated.permitted
        AND ${edgeScopeCondition({ characterFocus, userId })}
    )
  `;
}

function buildCandidatesQuery(input: CandidateQueryInput): Prisma.Sql {
  const scopeCtes = buildScopeCtes(input);
  return Prisma.sql`
    WITH ${buildPositionsCte(input.readerBooks)},
    ${buildGatedCte(input)},
    ${scopeCtes}
  `;
}

function buildCandidateWhere(input: CandidateQueryInput): Prisma.Sql {
  const { filters } = input;
  const conditions: Prisma.Sql[] = [];
  if (filters.categories !== undefined && filters.categories.length > 0) {
    conditions.push(Prisma.sql`category = ANY(${filters.categories}::text[])`);
  }
  if (filters.relationshipTypes !== undefined && filters.relationshipTypes.length > 0) {
    conditions.push(Prisma.sql`type = ANY(${filters.relationshipTypes}::text[])`);
  }
  if (filters.isCanonical !== undefined) {
    conditions.push(Prisma.sql`is_canonical = ${filters.isCanonical}`);
  }
  conditions.push(...scopedStateConditions(input));
  return conditions.length === 0 ? Prisma.sql`true` : Prisma.join(conditions, " AND ");
}

function buildEffectiveStateCtes(input: CandidateQueryInput): Prisma.Sql {
  return Prisma.sql`
    ranked AS (
      SELECT
        gated.*,
        ROW_NUMBER() OVER (
          PARTITION BY gated.relationship_id
          ORDER BY gated.part_number DESC NULLS LAST, gated.created_at DESC, gated.id DESC
        ) AS effective_rank,
        max(gated.updated_at) FILTER (WHERE ${FULLY_UNMASKED_STATE})
          OVER (PARTITION BY gated.relationship_id) AS unmasked_changed_at
      FROM gated
    ),
    candidates AS (
      SELECT
        rel.id,
        rel.created_at,
        ${participantColumns(input.characterFocus)},
        eff.is_type_spoiler AS type_hidden,
        ${maskedEdgeColumns(Prisma.sql`eff.is_type_spoiler`)},
        CASE
          WHEN eff.status = ${ENDED_STATUS} AND NOT eff.end_reached THEN NULL
          ELSE eff.status
        END AS status,
        CASE WHEN eff.is_description_spoiler THEN NULL ELSE eff.description END AS description,
        GREATEST(
          rel.created_at,
          CASE
            WHEN eff.is_type_spoiler THEN NULL
            ELSE GREATEST(rel.updated_at, eff.unmasked_changed_at)
          END
        ) AS visible_changed_at
      FROM ranked eff
      JOIN character_relationships rel ON rel.id = eff.relationship_id
      ${PARTICIPANTS_JOIN}
      WHERE eff.effective_rank = 1
        AND eff.permitted
        AND ${edgeScopeCondition(input)}
    )
  `;
}

function buildGatedCte(input: EdgeScopeInput): Prisma.Sql {
  return Prisma.sql`
    gated AS (
      SELECT
        st.id,
        st.relationship_id,
        st.book_id,
        st.status,
        st.description,
        st.is_type_spoiler,
        st.is_description_spoiler,
        st.created_at,
        st.updated_at,
        pos.part_number,
        (NOT st.hide_relationship_as_spoiler AND ${reachedSql(INTRODUCTION_MARKER)}) AS permitted,
        ${reachedSql(END_MARKER)} AS end_reached
      FROM character_relationship_book_states st
      JOIN pos ON pos.book_id = st.book_id
      ${incidentStatesFilter(input)}
    )
  `;
}

function buildGlobalCtes(input: CandidateQueryInput): Prisma.Sql {
  const typeHidden = Prisma.sql`COALESCE(summaries.type_hidden, false)`;
  return Prisma.sql`
    summaries AS (
      SELECT
        gated.relationship_id,
        bool_or(gated.is_type_spoiler) AS type_hidden,
        max(gated.updated_at) FILTER (WHERE ${FULLY_UNMASKED_STATE}) AS unmasked_changed_at,
        ${summaryStateFilterMatch(input.filters)} AS state_filter_match,
        ${summaryBookMatch(input.filters)} AS book_match,
        ${summaryDescriptionMatch(input.filters)} AS description_match
      FROM gated
      WHERE gated.permitted
      GROUP BY gated.relationship_id
    ),
    candidates AS (
      SELECT
        rel.id,
        rel.created_at,
        ${participantColumns(input.characterFocus)},
        ${typeHidden} AS type_hidden,
        ${maskedEdgeColumns(typeHidden)},
        summaries.state_filter_match,
        summaries.book_match,
        summaries.description_match,
        GREATEST(
          rel.created_at,
          CASE
            WHEN ${typeHidden} THEN NULL
            ELSE GREATEST(rel.updated_at, summaries.unmasked_changed_at)
          END
        ) AS visible_changed_at
      FROM character_relationships rel
      ${PARTICIPANTS_JOIN}
      LEFT JOIN summaries ON summaries.relationship_id = rel.id
      WHERE ${edgeScopeCondition(input)}
        AND (
          summaries.relationship_id IS NOT NULL
          OR NOT EXISTS (
            SELECT 1
            FROM character_relationship_book_states any_state
            WHERE any_state.relationship_id = rel.id
          )
        )
    )
  `;
}

function buildPositionsCte(readerBooks: ReaderBook[]): Prisma.Sql {
  const units = readerBooks.map((book) => readerUnitsOf(book.position));
  return Prisma.sql`
    pos AS (
      SELECT *
      FROM unnest(
        ${readerBooks.map((book) => book.id)}::uuid[],
        ${readerBooks.map((book) => book.partNumber)}::int[],
        ${readerBooks.map((book) => book.position.kind)}::text[],
        ${units.map((unit) => unit.page)}::int[],
        ${units.map((unit) => unit.chapter)}::int[],
        ${units.map((unit) => unit.audioSeconds)}::int[]
      ) AS pos(book_id, part_number, kind, page, chapter, audio_seconds)
    )
  `;
}

function buildScopeCtes(input: CandidateQueryInput): Prisma.Sql {
  switch (input.scope.kind) {
    case "as_of":
    case "direct":
      return buildEffectiveStateCtes(input);
    case "global":
      return buildGlobalCtes(input);
    default:
      return assertNever(input.scope);
  }
}

function chapterDeclaredSql(chapter: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`COALESCE(${chapter} ~ '[^[:space:]]', false)`;
}

function edgeScopeCondition({ characterFocus, userId }: EdgeScopeInput): Prisma.Sql {
  if (characterFocus === null) {
    return Prisma.sql`rel.user_id = ${userId}::uuid`;
  }
  return Prisma.sql`rel.user_id = ${userId}::uuid
    AND ${focusedEdgeCondition({ edge: Prisma.sql`rel`, focus: characterFocus })}`;
}

function effectiveStateConditions(filters: RelationshipListFilters): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (filters.statuses !== undefined && filters.statuses.length > 0) {
    conditions.push(Prisma.sql`status = ANY(${filters.statuses}::text[])`);
  }
  if (filters.q !== undefined) {
    conditions.push(
      searchCondition({
        descriptionMatch: ilikeContains({ column: Prisma.sql`description`, search: filters.q }),
        search: filters.q,
      }),
    );
  }
  return conditions;
}

function focusedEdgeCondition({
  edge,
  focus,
}: {
  edge: Prisma.Sql;
  focus: RelationshipListCharacterFocus;
}): Prisma.Sql {
  const sourceId = Prisma.sql`${edge}.source_character_id`;
  const targetId = Prisma.sql`${edge}.target_character_id`;
  const characterId = Prisma.sql`${focus.characterId}::uuid`;
  if (focus.otherCharacterId === null) {
    return Prisma.sql`(${sourceId} = ${characterId} OR ${targetId} = ${characterId})`;
  }
  const otherCharacterId = Prisma.sql`${focus.otherCharacterId}::uuid`;
  return Prisma.sql`(
    (${sourceId} = ${characterId} AND ${targetId} = ${otherCharacterId})
    OR (${sourceId} = ${otherCharacterId} AND ${targetId} = ${characterId})
  )`;
}

function globalStateConditions(filters: RelationshipListFilters): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (hasStateValueFilter(filters)) {
    conditions.push(Prisma.sql`state_filter_match IS TRUE`);
  }
  if (filters.bookId !== undefined) {
    conditions.push(Prisma.sql`book_match IS TRUE`);
  }
  if (filters.q !== undefined) {
    conditions.push(
      searchCondition({
        descriptionMatch: Prisma.sql`description_match IS TRUE`,
        search: filters.q,
      }),
    );
  }
  return conditions;
}

function groupEdgesByCounterpart(
  rows: z.infer<typeof GroupEdgeRowSchema>[],
): RelationshipGroupIds[] {
  const relationshipIdsByCounterpart = new Map<string, string[]>();
  for (const row of rows) {
    const relationshipIds = relationshipIdsByCounterpart.get(row.counterpartId);
    if (relationshipIds === undefined) {
      relationshipIdsByCounterpart.set(row.counterpartId, [row.id]);
    } else {
      relationshipIds.push(row.id);
    }
  }
  return [...relationshipIdsByCounterpart].map(([counterpartId, relationshipIds]) => ({
    counterpartId,
    relationshipIds,
  }));
}

function hasStateValueFilter(filters: RelationshipListFilters): boolean {
  return filters.statuses !== undefined && filters.statuses.length > 0;
}

function incidentStatesFilter({ characterFocus, userId }: EdgeScopeInput): Prisma.Sql {
  if (characterFocus === null) {
    return Prisma.empty;
  }
  return Prisma.sql`
    WHERE st.relationship_id IN (
      SELECT incident.id
      FROM character_relationships incident
      WHERE incident.user_id = ${userId}::uuid
        AND ${focusedEdgeCondition({ edge: Prisma.sql`incident`, focus: characterFocus })}
    )
  `;
}

function integerChapterSql(chapter: Prisma.Sql): Prisma.Sql {
  const digits = Prisma.sql`substring(${chapter} from '[0-9]+')::numeric`;
  return Prisma.sql`(CASE
    WHEN ${chapter} ~ '^[[:space:]]*[0-9]+[[:space:]]*$'
      AND ${digits} <= ${Number.MAX_SAFE_INTEGER}::numeric
    THEN ${digits}
  END)`;
}

function maskedEdgeColumns(typeHidden: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.category END AS category,
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.type END AS type,
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.custom_type END AS custom_type,
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.source_label END AS source_label,
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.target_label END AS target_label,
    CASE WHEN ${typeHidden} THEN NULL ELSE rel.is_canonical END AS is_canonical
  `;
}

function narrowingBookConditions({
  characterFocus,
  narrowingBooks,
  userId,
}: CandidateQueryInput): Prisma.Sql[] {
  if (narrowingBooks === null) {
    return [];
  }
  return [
    Prisma.sql`id IN (
      WITH ${buildPositionsCte(narrowingBooks)},
      ${buildGatedCte({ characterFocus, userId })}
      SELECT gated.relationship_id FROM gated WHERE gated.permitted
    )`,
  ];
}

function participantColumns(characterFocus: Nullable<RelationshipListCharacterFocus>): Prisma.Sql {
  if (characterFocus === null) {
    return Prisma.sql`
      LEAST(source_character.name, target_character.name) AS primary_name,
      GREATEST(source_character.name, target_character.name) AS secondary_name
    `;
  }
  const isFocusSource = Prisma.sql`rel.source_character_id = ${characterFocus.characterId}::uuid`;
  const otherName = Prisma.sql`CASE
    WHEN ${isFocusSource} THEN target_character.name
    ELSE source_character.name
  END`;
  return Prisma.sql`
    ${otherName} AS primary_name,
    ${otherName} AS secondary_name,
    CASE
      WHEN ${isFocusSource} THEN rel.target_character_id
      ELSE rel.source_character_id
    END AS counterpart_id
  `;
}

function reachedSql(marker: ContentMarkerColumns): Prisma.Sql {
  const markerChapterNumber = integerChapterSql(marker.chapter);
  const comparablePage = Prisma.sql`(
    ${marker.page} IS NOT NULL AND pos.page IS NOT NULL
  )`;
  const comparableChapter = Prisma.sql`(
    ${markerChapterNumber} IS NOT NULL AND pos.chapter IS NOT NULL
  )`;
  const comparableAudio = Prisma.sql`(
    ${marker.audioSeconds} IS NOT NULL AND pos.audio_seconds IS NOT NULL
  )`;
  return Prisma.sql`(CASE
    WHEN ${marker.page} IS NULL
      AND ${marker.audioSeconds} IS NULL
      AND NOT ${chapterDeclaredSql(marker.chapter)} THEN true
    WHEN pos.kind = ${READER_POSITION_KIND.finished} THEN true
    WHEN pos.kind IS DISTINCT FROM ${READER_POSITION_KIND.position} THEN false
    ELSE (${comparablePage} OR ${comparableChapter} OR ${comparableAudio})
      AND NOT (${comparablePage} AND pos.page < ${marker.page})
      AND NOT (${comparableChapter} AND pos.chapter < ${markerChapterNumber})
      AND NOT (${comparableAudio} AND pos.audio_seconds < ${marker.audioSeconds})
  END)`;
}

function readerUnitsOf(position: ReaderBookPosition): ReaderUnits {
  if (position.kind !== "position") {
    return NO_READER_UNITS;
  }
  return {
    audioSeconds: position.reader.audioSeconds ?? null,
    chapter: position.reader.chapter ?? null,
    page: position.reader.page ?? null,
  };
}

function scopedStateConditions(input: CandidateQueryInput): Prisma.Sql[] {
  const { filters, scope } = input;
  switch (scope.kind) {
    case "as_of":
      return effectiveStateConditions(filters);
    case "direct":
      return [...effectiveStateConditions(filters), ...narrowingBookConditions(input)];
    case "global":
      return globalStateConditions(filters);
    default:
      return assertNever(scope);
  }
}

function searchCondition({
  descriptionMatch,
  search,
}: {
  descriptionMatch: Prisma.Sql;
  search: string;
}): Prisma.Sql {
  const searchableColumns = [
    Prisma.sql`primary_name`,
    Prisma.sql`secondary_name`,
    Prisma.sql`custom_type`,
    Prisma.sql`source_label`,
    Prisma.sql`target_label`,
  ];
  const matches = searchableColumns.map((column) => ilikeContains({ column, search }));
  return Prisma.sql`(${Prisma.join([...matches, descriptionMatch], " OR ")})`;
}

function summaryBookMatch(filters: RelationshipListFilters): Prisma.Sql {
  if (filters.bookId === undefined) {
    return Prisma.sql`true`;
  }
  return Prisma.sql`bool_or(gated.book_id = ${filters.bookId}::uuid)`;
}

function summaryDescriptionMatch(filters: RelationshipListFilters): Prisma.Sql {
  if (filters.q === undefined) {
    return Prisma.sql`false`;
  }
  const descriptionMatch = ilikeContains({
    column: Prisma.sql`gated.description`,
    search: filters.q,
  });
  return Prisma.sql`bool_or(NOT gated.is_description_spoiler AND ${descriptionMatch})`;
}

function summaryStateFilterMatch(filters: RelationshipListFilters): Prisma.Sql {
  if (filters.statuses === undefined || filters.statuses.length === 0) {
    return Prisma.sql`true`;
  }
  return Prisma.sql`bool_or((CASE
      WHEN gated.status = ${ENDED_STATUS} AND NOT gated.end_reached THEN NULL
      ELSE gated.status
    END) = ANY(${filters.statuses}::text[]))`;
}
