import { z } from "zod";

import {
  CharacterRelationshipDetailsViewSchema,
  READING_POSITION_QUERY_KEYS,
  RelationshipBookStateStatusSchema,
  RelationshipCategorySchema,
  type RelationshipReaderScope,
  RelationshipReaderScopeSchema,
  type RelationshipType,
  RelationshipTypeSchema,
  SafeBookStateViewSchema,
  SafeParticipantViewSchema,
  SafeRelationshipEdgeViewSchema,
} from "./character-relationships.js";
import {
  createPaginatedSchema,
  normalizeSearch,
  paginationQueryFields,
  readingPositionQueryFields,
} from "./common.js";
import { CountSchema, queryStringArray } from "./internal.js";

export const CHARACTER_RELATIONSHIP_LIST_LIMITS = {
  pageSizeDefault: 20,
  searchMax: 100,
  searchMin: 2,
} as const;

export const CharacterRelationshipListSortSchema = z.enum([
  "name_asc",
  "name_desc",
  "newest",
  "recently_updated",
]);

export type CharacterRelationshipListSort = z.infer<typeof CharacterRelationshipListSortSchema>;

const refineCharacterRelationshipListQuery = (
  value: {
    bookId?: string;
    contextAudioSeconds?: number;
    contextBookId?: string;
    contextChapter?: number;
    contextPage?: number;
    otherCharacterId?: string;
    scope: RelationshipReaderScope;
    scopeId: string;
  },
  ctx: z.RefinementCtx,
): void => {
  if (value.otherCharacterId !== undefined && value.scope !== "character") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "otherCharacterId requires the character scope",
      path: ["otherCharacterId"],
    });
  }
  if (value.otherCharacterId !== undefined && value.otherCharacterId === value.scopeId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "otherCharacterId must differ from scopeId",
      path: ["otherCharacterId"],
    });
  }
  if (value.scope === "book" && value.contextBookId !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "contextBookId is not allowed with the book scope",
      path: ["contextBookId"],
    });
  }
  if (value.bookId !== undefined && value.scope !== "character") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "bookId is only allowed with the character scope",
      path: ["bookId"],
    });
  }
  const hasSelectedBook = value.scope === "book" || value.contextBookId !== undefined;
  const positionKey = READING_POSITION_QUERY_KEYS.find((key) => value[key] !== undefined);
  if (positionKey !== undefined && !hasSelectedBook) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "A reading position requires the book scope or a contextBookId",
      path: [positionKey],
    });
  }
};

const characterRelationshipListCriteriaFields = {
  ...readingPositionQueryFields,
  ...paginationQueryFields({
    pageSizeDefault: CHARACTER_RELATIONSHIP_LIST_LIMITS.pageSizeDefault,
  }),
  bookId: z.uuid().optional(),
  categories: queryStringArray(RelationshipCategorySchema),
  contextBookId: z.uuid().optional(),
  isCanonical: z.stringbool().optional(),
  q: z
    .string()
    .transform(normalizeSearch)
    .pipe(
      z
        .string()
        .min(CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMin)
        .max(CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMax)
        .optional(),
    )
    .optional(),
  relationshipTypes: queryStringArray(RelationshipTypeSchema),
  sort: CharacterRelationshipListSortSchema.default("name_asc"),
  statuses: queryStringArray(RelationshipBookStateStatusSchema),
};

export const CharacterRelationshipListQuerySchema = z
  .object({
    ...characterRelationshipListCriteriaFields,
    otherCharacterId: z.uuid().optional(),
    scope: RelationshipReaderScopeSchema,
    scopeId: z.uuid(),
  })
  .superRefine(refineCharacterRelationshipListQuery);

export type CharacterRelationshipListQuery = z.infer<typeof CharacterRelationshipListQuerySchema>;

export const CharacterRelationshipListItemViewSchema = z.object({
  bookSummaries: z.array(SafeBookStateViewSchema),
  effectiveState: SafeBookStateViewSchema.nullable(),
  relationship: SafeRelationshipEdgeViewSchema,
});

export type CharacterRelationshipListItemView = z.infer<
  typeof CharacterRelationshipListItemViewSchema
>;

export const PaginatedCharacterRelationshipListViewSchema = createPaginatedSchema(
  CharacterRelationshipListItemViewSchema,
);

export type PaginatedCharacterRelationshipListView = z.infer<
  typeof PaginatedCharacterRelationshipListViewSchema
>;

export const CharacterRelationshipGroupsQuerySchema = z
  .object({
    ...characterRelationshipListCriteriaFields,
    characterId: z.uuid(),
  })
  .superRefine((value, ctx) =>
    refineCharacterRelationshipListQuery(
      { ...value, scope: "character", scopeId: value.characterId },
      ctx,
    ),
  );

export type CharacterRelationshipGroupsQuery = z.infer<
  typeof CharacterRelationshipGroupsQuerySchema
>;

export const CharacterRelationshipGroupViewSchema = z.object({
  counterpart: SafeParticipantViewSchema,
  relationships: z.array(CharacterRelationshipListItemViewSchema),
});

export type CharacterRelationshipGroupView = z.infer<typeof CharacterRelationshipGroupViewSchema>;

export const RelationshipCategoryCountsSchema = z.object({
  all: CountSchema,
  byCategory: z.record(RelationshipCategorySchema, CountSchema),
});

export type RelationshipCategoryCounts = z.infer<typeof RelationshipCategoryCountsSchema>;

export const PaginatedCharacterRelationshipGroupsViewSchema = createPaginatedSchema(
  CharacterRelationshipGroupViewSchema,
).extend({
  categoryCounts: RelationshipCategoryCountsSchema,
  relationshipCount: z.number().int(),
});

export type PaginatedCharacterRelationshipGroupsView = z.infer<
  typeof PaginatedCharacterRelationshipGroupsViewSchema
>;

const refineOwnedCharacterRelationshipsQuery = (
  value: {
    bookId?: string;
    characterId?: string;
    otherCharacterId?: string;
    relationshipTypes?: RelationshipType[];
  },
  ctx: z.RefinementCtx,
): void => {
  if ((value.bookId === undefined) === (value.characterId === undefined)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Exactly one of bookId or characterId is required",
      path: [value.bookId === undefined ? "characterId" : "bookId"],
    });
  }
  if (value.characterId === undefined && value.otherCharacterId !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "otherCharacterId requires characterId",
      path: ["otherCharacterId"],
    });
  }
  if (value.characterId === undefined && value.relationshipTypes !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "relationshipTypes requires characterId",
      path: ["relationshipTypes"],
    });
  }
  if (value.otherCharacterId !== undefined && value.otherCharacterId === value.characterId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "otherCharacterId must differ from characterId",
      path: ["otherCharacterId"],
    });
  }
};

export const OwnedCharacterRelationshipsQuerySchema = z
  .object({
    ...paginationQueryFields({
      pageSizeDefault: CHARACTER_RELATIONSHIP_LIST_LIMITS.pageSizeDefault,
    }),
    bookId: z.uuid().optional(),
    characterId: z.uuid().optional(),
    otherCharacterId: z.uuid().optional(),
    relationshipTypes: queryStringArray(RelationshipTypeSchema),
  })
  .superRefine(refineOwnedCharacterRelationshipsQuery);

export type OwnedCharacterRelationshipsQuery = z.infer<
  typeof OwnedCharacterRelationshipsQuerySchema
>;

export const PaginatedOwnedCharacterRelationshipsViewSchema = createPaginatedSchema(
  CharacterRelationshipDetailsViewSchema,
);

export type PaginatedOwnedCharacterRelationshipsView = z.infer<
  typeof PaginatedOwnedCharacterRelationshipsViewSchema
>;
