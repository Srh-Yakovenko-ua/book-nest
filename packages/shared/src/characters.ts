import { z } from "zod";

import {
  createPaginatedSchema,
  ExpectedImpactSchema,
  ImpactHiddenScopeSchema,
  paginationQueryFields,
} from "./common.js";
import { CountSchema, querySelection, queryStringArray } from "./internal.js";
import { MediaViewSchema } from "./media.js";
import { SpeciesRefViewSchema } from "./species.js";
import { TagViewSchema } from "./tags.js";

export const CHARACTER_TEXT_MAX = {
  customGender: 60,
  longText: 5000,
  name: 200,
  pronouns: 60,
  shortText: 200,
} as const;

const CHARACTER_SEARCH_MAX = 100;
export const CHARACTER_ALIASES_MAX = 30;
const CHARACTER_ROLES_MAX = 20;
const CHARACTER_TAGS_MAX = 15;
const CHARACTERS_DEFAULT_PAGE_SIZE = 20;

export const CHARACTER_INT4_MAX = 2147483647;

export const CHARACTER_SUGGESTIONS_LIMIT_DEFAULT = 10;
export const CHARACTER_SUGGESTIONS_LIMIT_MAX = 50;
export const CHARACTER_DUPLICATE_CANDIDATES_MAX = 20;

export const CHARACTER_CUSTOM_LABELS_MAX = {
  roles: 50,
  statuses: 50,
} as const;

export const CHARACTER_ERROR_CODES = {
  alreadyLinkedToBook: "character_already_linked_to_book",
  bookNotFound: "character_book_not_found",
  impactChanged: "character_impact_changed",
  mediaOwnershipMismatch: "media_ownership_mismatch",
  notFound: "character_not_found",
  ownershipMismatch: "character_ownership_mismatch",
  seriesNotFound: "character_series_not_found",
  tagNotFound: "character_tag_not_found",
  validationFailed: "validation_failed",
} as const;

export const CHARACTER_MERGE_ERROR_CODES = {
  conflict: "character_merge_conflict",
  notFound: "character_merge_not_found",
  sameCharacter: "character_merge_self",
} as const;

export const CHARACTER_FORM_ERROR_CODES = {
  characterNotFound: "character_form_character_not_found",
  duplicateName: "character_form_duplicate_name",
  mediaOwnershipMismatch: "media_ownership_mismatch",
  notFound: "character_form_not_found",
} as const;

export const CharacterEntityKindSchema = z.enum(["individual", "collective", "unknown"]);

export type CharacterEntityKind = z.infer<typeof CharacterEntityKindSchema>;

export const CharacterGenderSchema = z.enum([
  "female",
  "male",
  "non_binary",
  "agender_or_na",
  "unknown",
  "custom",
]);

export type CharacterGender = z.infer<typeof CharacterGenderSchema>;

export const CharacterAttitudeSchema = z.enum([
  "like",
  "neutral",
  "distrust",
  "dislike",
  "hate",
  "unsure",
]);

export type CharacterAttitude = z.infer<typeof CharacterAttitudeSchema>;

export const CharacterAliasTypeSchema = z.enum([
  "nickname",
  "title",
  "pseudonym",
  "true_name",
  "former_name",
  "translation",
  "other",
]);

export type CharacterAliasType = z.infer<typeof CharacterAliasTypeSchema>;

export const CharacterFormTypeSchema = z.enum([
  "reincarnation",
  "transformation",
  "alter_ego",
  "true_form",
  "disguise",
  "other",
]);

export type CharacterFormType = z.infer<typeof CharacterFormTypeSchema>;

export const BOOK_CHARACTER_UNSPECIFIED = {
  importance: "not_specified",
  status: "not_specified",
} as const;

export const BookCharacterImportanceSchema = z.enum([
  "central",
  "major",
  "supporting",
  "episodic",
  "mentioned",
  BOOK_CHARACTER_UNSPECIFIED.importance,
]);

export type BookCharacterImportance = z.infer<typeof BookCharacterImportanceSchema>;

export const BookCharacterStatusSchema = z.enum([
  "active",
  "missing",
  "dead",
  "unknown",
  "transformed",
  "other",
  BOOK_CHARACTER_UNSPECIFIED.status,
]);

export type BookCharacterStatus = z.infer<typeof BookCharacterStatusSchema>;

export const BookCharacterNarratorTypeSchema = z.enum([
  "first_person",
  "third_person_limited",
  "third_person_omniscient",
  "other",
]);

export type BookCharacterNarratorType = z.infer<typeof BookCharacterNarratorTypeSchema>;

export const BookCharacterRoleTypeSchema = z.enum([
  "protagonist",
  "deuteragonist",
  "antagonist",
  "love_interest",
  "supporting",
  "episodic",
  "mentioned",
  "custom",
]);

export type BookCharacterRoleType = z.infer<typeof BookCharacterRoleTypeSchema>;

const optionalText = (max: number) => z.string().trim().max(max).nullish();

const optionalInt4 = () => z.coerce.number().int().positive().max(CHARACTER_INT4_MAX).nullish();

const optionalNonNegativeInt4 = () =>
  z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).nullish();

const CharacterAliasInputSchema = z.object({
  bookId: z.string().uuid().nullish(),
  isSpoiler: z.boolean().default(false),
  name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name),
  position: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).optional(),
  type: CharacterAliasTypeSchema.default("nickname"),
});

const BookCharacterRoleInputSchema = z.object({
  customRole: optionalText(CHARACTER_TEXT_MAX.shortText),
  isSpoiler: z.boolean().default(false),
  position: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).optional(),
  roleType: BookCharacterRoleTypeSchema,
});

export const CharacterInputSchema = z
  .object({
    aliases: z.array(CharacterAliasInputSchema).max(CHARACTER_ALIASES_MAX).default([]),
    avatarMediaId: z.string().uuid().nullish(),
    customGender: optionalText(CHARACTER_TEXT_MAX.customGender),
    entityKind: CharacterEntityKindSchema.default("individual"),
    gender: CharacterGenderSchema.default("unknown"),
    globalAttitude: CharacterAttitudeSchema.nullish(),
    isFavorite: z.boolean().default(false),
    name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name),
    neutralDescription: optionalText(CHARACTER_TEXT_MAX.longText),
    pronouns: optionalText(CHARACTER_TEXT_MAX.pronouns),
    speciesId: z.string().uuid().nullable().default(null),
  })
  .superRefine((value, ctx) => {
    if (value.gender === "custom" && (value.customGender ?? "").trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "customGender is required when gender is custom",
        path: ["customGender"],
      });
    }
  });

export type CharacterInput = z.infer<typeof CharacterInputSchema>;

export const BookCharacterProfileInputSchema = z.object({
  appearanceNotes: optionalText(CHARACTER_TEXT_MAX.longText),
  appearanceNotesIsSpoiler: z.boolean().default(false),
  attitude: CharacterAttitudeSchema.nullish(),
  description: optionalText(CHARACTER_TEXT_MAX.longText),
  descriptionIsSpoiler: z.boolean().default(false),
  displayName: optionalText(CHARACTER_TEXT_MAX.shortText),
  displayNameIsSpoiler: z.boolean().default(false),
  firstAppearanceAudioSeconds: optionalNonNegativeInt4(),
  firstAppearanceChapter: optionalText(CHARACTER_TEXT_MAX.shortText),
  firstAppearanceNote: optionalText(CHARACTER_TEXT_MAX.shortText),
  firstAppearancePage: optionalInt4(),
  importance: BookCharacterImportanceSchema.default(BOOK_CHARACTER_UNSPECIFIED.importance),
  isPovCharacter: z.boolean().default(false),
  isUnreliableNarrator: z.boolean().default(false),
  isUnreliableNarratorSpoiler: z.boolean().default(false),
  narratorType: BookCharacterNarratorTypeSchema.nullish(),
  personalImpression: optionalText(CHARACTER_TEXT_MAX.longText),
  personalImpressionIsSpoiler: z.boolean().default(false),
  portraitIsSpoiler: z.boolean().default(false),
  portraitMediaId: z.string().uuid().nullish(),
  roles: z.array(BookCharacterRoleInputSchema).max(CHARACTER_ROLES_MAX).default([]),
  sortOrder: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).nullish(),
  speciesOverrideId: z.string().uuid().nullable().default(null),
  speciesOverrideIsSpoiler: z.boolean().default(false),
  status: BookCharacterStatusSchema.default(BOOK_CHARACTER_UNSPECIFIED.status),
  statusCustomText: optionalText(CHARACTER_TEXT_MAX.shortText),
  statusIsSpoiler: z.boolean().default(false),
});

export type BookCharacterProfileInput = z.infer<typeof BookCharacterProfileInputSchema>;

export const CreateCharacterSchema = z.object({
  character: CharacterInputSchema,
  firstAppearance: z
    .object({
      bookId: z.string().uuid(),
      bookProfile: BookCharacterProfileInputSchema,
    })
    .optional(),
});

export type CreateCharacter = z.infer<typeof CreateCharacterSchema>;

export const CreateCharacterInBookSchema = z.discriminatedUnion("mode", [
  z.object({
    bookProfile: BookCharacterProfileInputSchema,
    characterId: z.string().uuid(),
    mode: z.literal("existing"),
  }),
  z.object({
    bookProfile: BookCharacterProfileInputSchema,
    character: CharacterInputSchema,
    mode: z.literal("new"),
  }),
]);

export type CreateCharacterInBook = z.infer<typeof CreateCharacterInBookSchema>;

const CharacterAliasReplaceInputSchema = z
  .object({
    isSpoiler: z.boolean().default(false),
    name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name),
    position: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).optional(),
    type: CharacterAliasTypeSchema.default("nickname"),
  })
  .strict();

export const UpdateCharacterSchema = z
  .object({
    aliases: z.array(CharacterAliasReplaceInputSchema).max(CHARACTER_ALIASES_MAX).optional(),
    avatarMediaId: z.string().uuid().nullish(),
    customGender: optionalText(CHARACTER_TEXT_MAX.customGender),
    entityKind: CharacterEntityKindSchema.optional(),
    gender: CharacterGenderSchema.optional(),
    globalAttitude: CharacterAttitudeSchema.nullish(),
    isFavorite: z.boolean().optional(),
    name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name).optional(),
    neutralDescription: optionalText(CHARACTER_TEXT_MAX.longText),
    pronouns: optionalText(CHARACTER_TEXT_MAX.pronouns),
    speciesId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.gender === "custom" && (value.customGender ?? "").trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "customGender is required when gender is custom",
        path: ["customGender"],
      });
    }
  });

export type UpdateCharacter = z.infer<typeof UpdateCharacterSchema>;

export const UpdateBookCharacterSchema = z
  .object({
    aliases: z.array(CharacterAliasReplaceInputSchema).max(CHARACTER_ALIASES_MAX).optional(),
    appearanceNotes: optionalText(CHARACTER_TEXT_MAX.longText),
    appearanceNotesIsSpoiler: z.boolean().optional(),
    attitude: CharacterAttitudeSchema.nullish(),
    description: optionalText(CHARACTER_TEXT_MAX.longText),
    descriptionIsSpoiler: z.boolean().optional(),
    displayName: optionalText(CHARACTER_TEXT_MAX.shortText),
    displayNameIsSpoiler: z.boolean().optional(),
    firstAppearanceAudioSeconds: optionalNonNegativeInt4(),
    firstAppearanceChapter: optionalText(CHARACTER_TEXT_MAX.shortText),
    firstAppearanceNote: optionalText(CHARACTER_TEXT_MAX.shortText),
    firstAppearancePage: optionalInt4(),
    importance: BookCharacterImportanceSchema.optional(),
    isPovCharacter: z.boolean().optional(),
    isUnreliableNarrator: z.boolean().optional(),
    isUnreliableNarratorSpoiler: z.boolean().optional(),
    narratorType: BookCharacterNarratorTypeSchema.nullish(),
    personalImpression: optionalText(CHARACTER_TEXT_MAX.longText),
    personalImpressionIsSpoiler: z.boolean().optional(),
    portraitIsSpoiler: z.boolean().optional(),
    portraitMediaId: z.string().uuid().nullish(),
    roles: z.array(BookCharacterRoleInputSchema).max(CHARACTER_ROLES_MAX).optional(),
    sortOrder: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).nullish(),
    speciesOverrideId: z.string().uuid().nullable().optional(),
    speciesOverrideIsSpoiler: z.boolean().optional(),
    status: BookCharacterStatusSchema.optional(),
    statusCustomText: optionalText(CHARACTER_TEXT_MAX.shortText),
    statusIsSpoiler: z.boolean().optional(),
    tagIds: z.array(z.string().uuid()).max(CHARACTER_TAGS_MAX).optional(),
  })
  .strict();

export type UpdateBookCharacter = z.infer<typeof UpdateBookCharacterSchema>;

export const CreateCharacterFormSchema = z
  .object({
    description: optionalText(CHARACTER_TEXT_MAX.longText),
    formType: CharacterFormTypeSchema.default("other"),
    isSpoiler: z.boolean().default(false),
    name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name),
    portraitMediaId: z.string().uuid().nullish(),
    position: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).optional(),
  })
  .strict();

export type CreateCharacterForm = z.infer<typeof CreateCharacterFormSchema>;

export const UpdateCharacterFormSchema = z
  .object({
    description: optionalText(CHARACTER_TEXT_MAX.longText),
    formType: CharacterFormTypeSchema.optional(),
    isSpoiler: z.boolean().optional(),
    name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name).optional(),
    portraitMediaId: z.string().uuid().nullish(),
    position: z.coerce.number().int().min(0).max(CHARACTER_INT4_MAX).optional(),
  })
  .strict();

export type UpdateCharacterForm = z.infer<typeof UpdateCharacterFormSchema>;

export const BookCharactersSortSchema = z.enum(["importance", "manual", "name"]);

export type BookCharactersSort = z.infer<typeof BookCharactersSortSchema>;

const ReadingContextQuerySchema = z.object({
  contextBookId: z.string().uuid().optional(),
});

export type ReadingContextQuery = z.infer<typeof ReadingContextQuerySchema>;

export const BookCharactersQuerySchema = ReadingContextQuerySchema.extend({
  ...paginationQueryFields({ pageSizeDefault: CHARACTERS_DEFAULT_PAGE_SIZE }),
  characterIds: querySelection(z.uuid()),
  favoritesOnly: z.stringbool().optional(),
  importance: queryStringArray(BookCharacterImportanceSchema),
  povOnly: z.stringbool().optional(),
  search: z.string().trim().max(CHARACTER_SEARCH_MAX).optional(),
  sort: BookCharactersSortSchema.default("manual"),
});

export type BookCharactersQuery = z.infer<typeof BookCharactersQuerySchema>;

export const BookCharacterSummaryQuerySchema = ReadingContextQuerySchema;

export type BookCharacterSummaryQuery = z.infer<typeof BookCharacterSummaryQuerySchema>;

export const DeleteCharacterQuerySchema = z.object({
  confirm: z.literal("true"),
  expectedImpact: ExpectedImpactSchema.optional(),
});

export type DeleteCharacterQuery = z.infer<typeof DeleteCharacterQuerySchema>;

export const CharacterDeletionResultSchema = z.object({
  characterId: z.string().uuid(),
  deletedAt: z.iso.datetime(),
  purgeAt: z.iso.datetime(),
});

export type CharacterDeletionResult = z.infer<typeof CharacterDeletionResultSchema>;

export const CharacterDeletionPreviewSchema = z.object({
  aliasCount: z.number().int(),
  appearanceCount: z.number().int(),
  expectedImpact: ExpectedImpactSchema,
  factCount: z.number().int(),
  formCount: z.number().int(),
  groupCount: z.number().int(),
  hiddenScope: ImpactHiddenScopeSchema,
  relationshipBookStateCount: z.number().int(),
  relationshipCount: z.number().int(),
  roleCount: z.number().int(),
  tagCount: z.number().int(),
  theoryCount: z.number().int(),
  unlinkedNoteCount: z.number().int(),
});

export type CharacterDeletionPreview = z.infer<typeof CharacterDeletionPreviewSchema>;

export const CharacterImpactChangedDetailsSchema = z.object({
  preview: CharacterDeletionPreviewSchema,
});

export type CharacterImpactChangedDetails = z.infer<typeof CharacterImpactChangedDetailsSchema>;

export const BookCharacterUnlinkPreviewSchema = z.object({
  aliasCount: z.number().int(),
  expectedImpact: ExpectedImpactSchema,
  factCount: z.number().int(),
  hiddenScope: ImpactHiddenScopeSchema,
  retainedRelationshipBookStateCount: z.number().int(),
  roleCount: z.number().int(),
  unlinkedNoteCount: z.number().int(),
});

export type BookCharacterUnlinkPreview = z.infer<typeof BookCharacterUnlinkPreviewSchema>;

export const UnlinkBookCharacterQuerySchema = z.object({
  expectedImpact: ExpectedImpactSchema.optional(),
});

export type UnlinkBookCharacterQuery = z.infer<typeof UnlinkBookCharacterQuerySchema>;

export const BookCharacterUnlinkImpactChangedDetailsSchema = z.object({
  preview: BookCharacterUnlinkPreviewSchema,
});

export type BookCharacterUnlinkImpactChangedDetails = z.infer<
  typeof BookCharacterUnlinkImpactChangedDetailsSchema
>;

export const CharacterAliasViewSchema = z.object({
  bookId: z.string().nullable(),
  id: z.string(),
  isSpoiler: z.boolean(),
  name: z.string(),
  position: z.number().int(),
  type: CharacterAliasTypeSchema,
});

export type CharacterAliasView = z.infer<typeof CharacterAliasViewSchema>;

export const BookCharacterRoleViewSchema = z.object({
  customRole: z.string().nullable(),
  id: z.string(),
  isSpoiler: z.boolean(),
  position: z.number().int(),
  roleType: BookCharacterRoleTypeSchema,
});

export type BookCharacterRoleView = z.infer<typeof BookCharacterRoleViewSchema>;

export const CharacterAppearanceBookSchema = z.object({
  cover: MediaViewSchema.nullable(),
  id: z.string(),
  series: z
    .object({
      id: z.string(),
      name: z.string(),
      partNumber: z.number().int().nullable(),
    })
    .nullable(),
  title: z.string(),
});

export type CharacterAppearanceBook = z.infer<typeof CharacterAppearanceBookSchema>;

export const BookCharacterViewSchema = z.object({
  appearanceNotes: z.string().nullable(),
  appearanceNotesIsSpoiler: z.boolean(),
  attitude: CharacterAttitudeSchema.nullable(),
  book: CharacterAppearanceBookSchema,
  bookId: z.string(),
  characterId: z.string(),
  createdAt: z.string(),
  description: z.string().nullable(),
  descriptionIsSpoiler: z.boolean(),
  displayName: z.string().nullable(),
  displayNameIsSpoiler: z.boolean(),
  firstAppearanceAudioSeconds: z.number().int().nullable(),
  firstAppearanceChapter: z.string().nullable(),
  firstAppearanceNote: z.string().nullable(),
  firstAppearancePage: z.number().int().nullable(),
  hiddenFields: z.array(z.string()),
  id: z.string(),
  importance: BookCharacterImportanceSchema,
  isPovCharacter: z.boolean(),
  isUnreliableNarrator: z.boolean().nullable(),
  isUnreliableNarratorSpoiler: z.boolean(),
  narratorType: BookCharacterNarratorTypeSchema.nullable(),
  personalImpression: z.string().nullable(),
  personalImpressionIsSpoiler: z.boolean(),
  portrait: MediaViewSchema.nullable(),
  portraitIsSpoiler: z.boolean(),
  roles: z.array(BookCharacterRoleViewSchema),
  sortOrder: z.number().int().nullable(),
  speciesOverride: SpeciesRefViewSchema.nullable(),
  speciesOverrideIsSpoiler: z.boolean(),
  status: BookCharacterStatusSchema.nullable(),
  statusCustomText: z.string().nullable(),
  statusIsSpoiler: z.boolean(),
  updatedAt: z.string(),
});

export type BookCharacterView = z.infer<typeof BookCharacterViewSchema>;

export const CharacterFormViewSchema = z.object({
  characterId: z.string(),
  createdAt: z.string(),
  description: z.string().nullable(),
  formType: CharacterFormTypeSchema,
  id: z.string(),
  isSpoiler: z.boolean(),
  name: z.string(),
  portrait: MediaViewSchema.nullable(),
  position: z.number().int(),
  updatedAt: z.string(),
});

export type CharacterFormView = z.infer<typeof CharacterFormViewSchema>;

export const CharacterFormListViewSchema = z.object({
  forms: z.array(CharacterFormViewSchema),
});

export type CharacterFormListView = z.infer<typeof CharacterFormListViewSchema>;

export const CharacterDetailsViewSchema = z.object({
  aliases: z.array(CharacterAliasViewSchema),
  appearances: z.array(BookCharacterViewSchema),
  archivedAt: z.string().nullable(),
  avatar: MediaViewSchema.nullable(),
  createdAt: z.string(),
  customGender: z.string().nullable(),
  entityKind: CharacterEntityKindSchema,
  forms: z.array(CharacterFormViewSchema),
  gender: CharacterGenderSchema,
  globalAttitude: CharacterAttitudeSchema.nullable(),
  hiddenFields: z.array(z.string()),
  id: z.string(),
  isFavorite: z.boolean(),
  name: z.string(),
  neutralDescription: z.string().nullable(),
  pronouns: z.string().nullable(),
  species: SpeciesRefViewSchema.nullable(),
  updatedAt: z.string(),
});

export type CharacterDetailsView = z.infer<typeof CharacterDetailsViewSchema>;

export const CharacterSummaryViewSchema = z.object({
  avatar: MediaViewSchema.nullable(),
  characterId: z.string(),
  displayName: z.string().nullable(),
  entityKind: CharacterEntityKindSchema,
  hiddenFields: z.array(z.string()),
  id: z.string(),
  importance: BookCharacterImportanceSchema,
  isFavorite: z.boolean(),
  isPovCharacter: z.boolean(),
  name: z.string(),
  portrait: MediaViewSchema.nullable(),
  status: BookCharacterStatusSchema.nullable(),
});

export type CharacterSummaryView = z.infer<typeof CharacterSummaryViewSchema>;

export const PaginatedCharacterSummarySchema = createPaginatedSchema(CharacterSummaryViewSchema);

export const BookCharacterRosterItemSchema = CharacterSummaryViewSchema.extend({
  descriptionPreview: z.string().nullable(),
  gender: CharacterGenderSchema.optional(),
  roles: z.array(BookCharacterRoleViewSchema),
  species: SpeciesRefViewSchema.nullable(),
  statusCustomText: z.string().nullable(),
});

export type BookCharacterRosterItem = z.infer<typeof BookCharacterRosterItemSchema>;

export const PaginatedBookCharacterRosterSchema = createPaginatedSchema(
  BookCharacterRosterItemSchema,
);

export const SeriesCharacterAppearanceViewSchema = z.object({
  attitude: CharacterAttitudeSchema.nullable(),
  attitudeChangedFromPrevious: z.boolean(),
  bookCharacterId: z.string(),
  bookId: z.string(),
  displayName: z.string().nullable(),
  hiddenFields: z.array(z.string()),
  importance: BookCharacterImportanceSchema,
  importanceChangedFromPrevious: z.boolean(),
  partNumber: z.number().int().nullable(),
  portrait: MediaViewSchema.nullable(),
  roles: z.array(BookCharacterRoleViewSchema),
  status: BookCharacterStatusSchema.nullable(),
  statusChangedFromPrevious: z.boolean(),
});

export type SeriesCharacterAppearanceView = z.infer<typeof SeriesCharacterAppearanceViewSchema>;

export const CharacterSeriesProfileViewSchema = z.object({
  aliases: z.array(CharacterAliasViewSchema),
  appearances: z.array(SeriesCharacterAppearanceViewSchema),
  avatar: MediaViewSchema.nullable(),
  characterId: z.string(),
  customGender: z.string().nullable(),
  entityKind: CharacterEntityKindSchema,
  gender: CharacterGenderSchema,
  globalAttitude: CharacterAttitudeSchema.nullable(),
  hiddenFields: z.array(z.string()),
  isFavorite: z.boolean(),
  name: z.string(),
  neutralDescription: z.string().nullable(),
  pronouns: z.string().nullable(),
  species: SpeciesRefViewSchema.nullable(),
});

export type CharacterSeriesProfileView = z.infer<typeof CharacterSeriesProfileViewSchema>;

export const CharacterListSortSchema = z.enum(["name", "recently_added", "recently_updated"]);

export type CharacterListSort = z.infer<typeof CharacterListSortSchema>;

export const CharactersListQuerySchema = z.object({
  archived: z.stringbool().optional(),
  attitude: queryStringArray(CharacterAttitudeSchema),
  bookId: z.string().uuid().optional(),
  contextBookId: z.string().uuid().optional(),
  favorite: z.stringbool().optional(),
  gender: queryStringArray(CharacterGenderSchema),
  groupId: queryStringArray(z.string().uuid()),
  hasPersonalImpression: z.stringbool().optional(),
  hasSpoilers: z.stringbool().optional(),
  importance: queryStringArray(BookCharacterImportanceSchema),
  multipleBooks: z.stringbool().optional(),
  ...paginationQueryFields({ pageSizeDefault: CHARACTERS_DEFAULT_PAGE_SIZE }),
  possibleDuplicates: z.stringbool().optional(),
  q: z.string().trim().max(CHARACTER_SEARCH_MAX).optional(),
  role: queryStringArray(BookCharacterRoleTypeSchema),
  seriesId: z.string().uuid().optional(),
  sort: CharacterListSortSchema.default("name"),
  speciesId: queryStringArray(z.string().uuid()),
  tagId: queryStringArray(z.string().uuid()),
});

export type CharactersListQuery = z.infer<typeof CharactersListQuerySchema>;

export const CharacterFacetsQuerySchema = CharactersListQuerySchema.omit({
  pageNumber: true,
  pageSize: true,
  sort: true,
});

export type CharacterFacetsQuery = z.infer<typeof CharacterFacetsQuerySchema>;

const characterFacetEntry = <Value extends z.ZodType>(value: Value) =>
  z.object({ count: CountSchema, value });

const CHARACTER_FACET_SELF_EXCLUSION_RULE =
  "Each count answers to every active filter except this dimension's own selection, so picking one value never hides the others. Values with no matching character are omitted.";

export const CharacterFacetsViewSchema = z.object({
  attitude: z
    .array(characterFacetEntry(CharacterAttitudeSchema))
    .describe(`Characters per overall attitude. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`),
  gender: z
    .array(characterFacetEntry(CharacterGenderSchema))
    .describe(`Characters per gender. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`),
  group: z
    .array(characterFacetEntry(z.uuid()))
    .describe(`Characters per group id. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`),
  importance: z
    .array(characterFacetEntry(BookCharacterImportanceSchema))
    .describe(
      `Characters per importance in any of their books, or in the context book when one is given. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`,
    ),
  role: z
    .array(characterFacetEntry(BookCharacterRoleTypeSchema))
    .describe(
      `Characters per role in any of their books, or in the context book when one is given. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`,
    ),
  species: z
    .array(characterFacetEntry(z.uuid()))
    .describe(`Characters per species id. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`),
  tag: z
    .array(characterFacetEntry(z.uuid()))
    .describe(`Characters per tag id. ${CHARACTER_FACET_SELF_EXCLUSION_RULE}`),
});

export type CharacterFacetsView = z.infer<typeof CharacterFacetsViewSchema>;

export const CHARACTER_OVERVIEW_LEADERS_MAX = 3;

export const CharacterOverviewLeaderSchema = z.object({
  avatar: MediaViewSchema.nullable(),
  id: z.string(),
  name: z.string(),
});

export type CharacterOverviewLeader = z.infer<typeof CharacterOverviewLeaderSchema>;

export const CharacterOverviewViewSchema = z.object({
  favoriteCount: z.number().int().nonnegative(),
  mostFrequent: z
    .object({
      appearanceCount: z.number().int().positive(),
      leaderCount: z.number().int().positive(),
      leaders: z.array(CharacterOverviewLeaderSchema).max(CHARACTER_OVERVIEW_LEADERS_MAX),
    })
    .nullable(),
  multipleBooksCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  withPersonalImpressionCount: z.number().int().nonnegative(),
});

export type CharacterOverviewView = z.infer<typeof CharacterOverviewViewSchema>;

export const CharacterCustomLabelUsageViewSchema = z.object({
  count: CountSchema,
  label: z.string(),
});

export type CharacterCustomLabelUsageView = z.infer<typeof CharacterCustomLabelUsageViewSchema>;

export const CharacterCustomLabelsViewSchema = z.object({
  roles: z.array(CharacterCustomLabelUsageViewSchema).max(CHARACTER_CUSTOM_LABELS_MAX.roles),
  statuses: z.array(CharacterCustomLabelUsageViewSchema).max(CHARACTER_CUSTOM_LABELS_MAX.statuses),
});

export type CharacterCustomLabelsView = z.infer<typeof CharacterCustomLabelsViewSchema>;

export const CharacterDuplicateCandidatesQuerySchema = z.object({
  aliases: queryStringArray(z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name)),
  characterId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(CHARACTER_TEXT_MAX.name).optional(),
  seriesId: z.string().uuid().optional(),
});

export type CharacterDuplicateCandidatesQuery = z.infer<
  typeof CharacterDuplicateCandidatesQuerySchema
>;

export const CharacterSuggestionsQuerySchema = ReadingContextQuerySchema.extend({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CHARACTER_SUGGESTIONS_LIMIT_MAX)
    .default(CHARACTER_SUGGESTIONS_LIMIT_DEFAULT),
  q: z.string().trim().max(CHARACTER_SEARCH_MAX).optional(),
});

export type CharacterSuggestionsQuery = z.infer<typeof CharacterSuggestionsQuerySchema>;

export const SeriesCharactersSortSchema = z.enum(["name", "importance"]);

export type SeriesCharactersSort = z.infer<typeof SeriesCharactersSortSchema>;

export const SeriesCharactersQuerySchema = ReadingContextQuerySchema.extend({
  includeFuture: z.stringbool().optional(),
  ...paginationQueryFields({ pageSizeDefault: CHARACTERS_DEFAULT_PAGE_SIZE }),
  q: z.string().trim().max(CHARACTER_SEARCH_MAX).optional(),
  sort: SeriesCharactersSortSchema.default("name"),
});

export type SeriesCharactersQuery = z.infer<typeof SeriesCharactersQuerySchema>;

export const SeriesCharacterProfileQuerySchema = ReadingContextQuerySchema.extend({
  includeFuture: z.stringbool().optional(),
});

export type SeriesCharacterProfileQuery = z.infer<typeof SeriesCharacterProfileQuerySchema>;

export const CharacterRevealFieldKeySchema = z.enum([
  "appearanceNotes",
  "bookAliases",
  "description",
  "displayName",
  "forms",
  "globalAliases",
  "personalImpression",
  "portrait",
  "roles",
  "speciesOverride",
  "status",
  "unreliableNarrator",
]);

export type CharacterRevealFieldKey = z.infer<typeof CharacterRevealFieldKeySchema>;

export const CharacterDetailsQuerySchema = ReadingContextQuerySchema.extend({
  revealFieldIds: queryStringArray(CharacterRevealFieldKeySchema),
});

export type CharacterDetailsQuery = z.infer<typeof CharacterDetailsQuerySchema>;

export const BookCharacterDetailsQuerySchema = CharacterDetailsQuerySchema.pick({
  revealFieldIds: true,
});

export type BookCharacterDetailsQuery = z.infer<typeof BookCharacterDetailsQuerySchema>;

export const SeriesReadingContextSourceSchema = z.enum([
  "current_book",
  "last_finished_book",
  "ambiguous",
  "none",
]);

export type SeriesReadingContextSource = z.infer<typeof SeriesReadingContextSourceSchema>;

export const SeriesReadingContextDefaultViewSchema = z.object({
  contextBookId: z.string().nullable(),
  partNumber: z.number().int().nullable(),
  source: SeriesReadingContextSourceSchema,
});

export type SeriesReadingContextDefaultView = z.infer<typeof SeriesReadingContextDefaultViewSchema>;

export const CharacterGlobalSummaryViewSchema = z.object({
  appearanceCount: z.number().int(),
  archivedAt: z.string().nullable(),
  avatar: MediaViewSchema.nullable(),
  customGender: z.string().nullable(),
  entityKind: CharacterEntityKindSchema,
  gender: CharacterGenderSchema,
  globalAttitude: CharacterAttitudeSchema.nullable(),
  id: z.string(),
  isFavorite: z.boolean(),
  name: z.string(),
  neutralDescription: z.string().nullable(),
  pronouns: z.string().nullable(),
  species: SpeciesRefViewSchema.nullable(),
  tags: z.array(TagViewSchema),
});

export type CharacterGlobalSummaryView = z.infer<typeof CharacterGlobalSummaryViewSchema>;

export const PaginatedCharacterGlobalSummarySchema = createPaginatedSchema(
  CharacterGlobalSummaryViewSchema,
);

export const CHARACTER_CATALOG_BOOKS_PREVIEW_MAX = 3;

export const CharacterCatalogItemViewSchema = CharacterGlobalSummaryViewSchema.extend({
  booksPreview: z.array(CharacterAppearanceBookSchema).max(CHARACTER_CATALOG_BOOKS_PREVIEW_MAX),
});

export type CharacterCatalogItemView = z.infer<typeof CharacterCatalogItemViewSchema>;

export const PaginatedCharacterCatalogSchema = createPaginatedSchema(
  CharacterCatalogItemViewSchema,
);

export const CharacterBooksQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: CHARACTERS_DEFAULT_PAGE_SIZE }),
});

export type CharacterBooksQuery = z.infer<typeof CharacterBooksQuerySchema>;

export const PaginatedCharacterBooksSchema = createPaginatedSchema(CharacterAppearanceBookSchema);

export const CharacterDuplicateCandidatesViewSchema = z.object({
  candidates: z.array(CharacterGlobalSummaryViewSchema),
});

export type CharacterDuplicateCandidatesView = z.infer<
  typeof CharacterDuplicateCandidatesViewSchema
>;

export const CharacterSuggestionsViewSchema = z.object({
  suggestions: z.array(CharacterGlobalSummaryViewSchema),
});

export type CharacterSuggestionsView = z.infer<typeof CharacterSuggestionsViewSchema>;

export const CHARACTER_SUMMARY_TOP_LIMIT = 5;

export const BookCharacterImportanceCountsSchema = z.object({
  central: z.number().int().nonnegative(),
  episodic: z.number().int().nonnegative(),
  major: z.number().int().nonnegative(),
  mentioned: z.number().int().nonnegative(),
  supporting: z.number().int().nonnegative(),
});

export type BookCharacterImportanceCounts = z.infer<typeof BookCharacterImportanceCountsSchema>;

export const BookCharacterSummaryViewSchema = z.object({
  bookId: z.string(),
  byImportance: BookCharacterImportanceCountsSchema,
  favoritesCount: z.number().int().nonnegative(),
  povCount: z.number().int().nonnegative(),
  top: z.array(CharacterSummaryViewSchema),
  totalVisibleCharacters: z.number().int().nonnegative(),
});

export type BookCharacterSummaryView = z.infer<typeof BookCharacterSummaryViewSchema>;

export const SeriesCharacterSummaryQuerySchema = ReadingContextQuerySchema;

export type SeriesCharacterSummaryQuery = z.infer<typeof SeriesCharacterSummaryQuerySchema>;

export const SeriesCharacterSummaryViewSchema = z.object({
  byImportance: BookCharacterImportanceCountsSchema,
  contextBookId: z.string().nullable(),
  favoritesCount: z.number().int().nonnegative(),
  povCount: z.number().int().nonnegative(),
  seriesId: z.string(),
  top: z.array(CharacterSummaryViewSchema),
  totalVisibleCharacters: z.number().int().nonnegative(),
});

export type SeriesCharacterSummaryView = z.infer<typeof SeriesCharacterSummaryViewSchema>;

export const CharacterMergePreviewQuerySchema = z
  .object({
    otherId: z.string().uuid(),
  })
  .strict();

export type CharacterMergePreviewQuery = z.infer<typeof CharacterMergePreviewQuerySchema>;

export const CharacterMergeInputSchema = z
  .object({
    otherId: z.string().uuid(),
  })
  .strict();

export type CharacterMergeInput = z.infer<typeof CharacterMergeInputSchema>;

export const CharacterMergeEntityCountsSchema = z.object({
  dropped: z.number().int().nonnegative(),
  moved: z.number().int().nonnegative(),
});

export type CharacterMergeEntityCounts = z.infer<typeof CharacterMergeEntityCountsSchema>;

export const CharacterMergeCountsSchema = z.object({
  aliases: CharacterMergeEntityCountsSchema,
  appearances: CharacterMergeEntityCountsSchema,
  facts: CharacterMergeEntityCountsSchema,
  forms: CharacterMergeEntityCountsSchema,
  memberships: CharacterMergeEntityCountsSchema,
  relationships: CharacterMergeEntityCountsSchema,
  roles: CharacterMergeEntityCountsSchema,
  tags: CharacterMergeEntityCountsSchema,
  theories: CharacterMergeEntityCountsSchema,
});

export type CharacterMergeCounts = z.infer<typeof CharacterMergeCountsSchema>;

export const CharacterMergePartySchema = z.object({
  id: z.string(),
  name: z.string(),
});

export type CharacterMergeParty = z.infer<typeof CharacterMergePartySchema>;

export const CharacterMergePreviewViewSchema = z.object({
  counts: CharacterMergeCountsSchema,
  hasHiddenRecords: z.boolean(),
  loser: CharacterMergePartySchema,
  survivor: CharacterMergePartySchema,
});

export type CharacterMergePreviewView = z.infer<typeof CharacterMergePreviewViewSchema>;

export const CharacterMergeResultViewSchema = z.object({
  counts: CharacterMergeCountsSchema,
  loserId: z.string(),
  survivor: CharacterMergePartySchema,
});

export type CharacterMergeResultView = z.infer<typeof CharacterMergeResultViewSchema>;
