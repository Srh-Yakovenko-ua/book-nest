import { z } from "zod";

import type { ReadingStatus } from "./book-enums.js";

import {
  BooleanQuerySchema,
  createPaginatedSchema,
  type Nullable,
  paginationQueryFields,
} from "./common.js";
import { CountSchema } from "./internal.js";
import {
  BOOK_NEST_PALETTE_COLORS,
  type BookNestPaletteColor,
  BookNestPaletteColorSchema,
} from "./palette.js";
import { TRASH_PAGE_SIZE_DEFAULT, TrashDeletionResultSchema } from "./trash.js";

export const TIMELINE_INPUT_LIMITS = {
  descriptionMax: 500,
  nameMax: 100,
  nameMin: 1,
} as const;

export const TIMELINE_EVENT_INPUT_LIMITS = {
  chapterMax: 100,
  descriptionMax: 5000,
  locationMax: 200,
  personalNoteMax: 3000,
  storyTimeMax: 100,
  summaryMax: 300,
  titleMax: 150,
  titleMin: 1,
} as const;

const EVENT_SEARCH_MAX = 100;
const EVENTS_DEFAULT_PAGE_SIZE = 50;

export const TIMELINE_EVENT_PAGE_MAX = 2147483647;

export const TIMELINE_ERROR_CODES = {
  bookNotFound: "timeline_book_not_found",
  crossBookRelation: "timeline_cross_book_relation",
  defaultTimelineDelete: "timeline_default_delete_forbidden",
  deleteStrategyRequired: "timeline_delete_strategy_required",
  duplicateName: "timeline_duplicate_name",
  duplicateRelation: "timeline_duplicate_relation",
  eventNotFound: "timeline_event_not_found",
  impactChanged: "timeline_impact_changed",
  invalidNeighbor: "timeline_invalid_neighbor",
  invalidResolvedBy: "timeline_invalid_resolved_by",
  invalidTargetTimeline: "timeline_invalid_target_timeline",
  pageExceedsBook: "timeline_page_exceeds_book",
  relationNotFound: "timeline_relation_not_found",
  reorderConflict: "timeline_reorder_conflict",
  selfRelation: "timeline_self_relation",
  targetTimelineRequired: "timeline_target_timeline_required",
  timelineNotFound: "timeline_not_found",
} as const;

export const TIMELINE_COLOR_KEYS = BOOK_NEST_PALETTE_COLORS;

export const TimelineColorKeySchema = BookNestPaletteColorSchema;

export type TimelineColorKey = BookNestPaletteColor;

export const TIMELINE_EVENT_TYPES = [
  "main",
  "mystery",
  "character_appearance",
  "death",
  "betrayal",
  "battle",
  "romance",
  "conflict",
  "travel",
  "magic",
  "politics",
  "conversation",
  "twist",
  "other",
] as const;

export const TimelineEventTypeSchema = z.enum(TIMELINE_EVENT_TYPES);

export type TimelineEventType = z.infer<typeof TimelineEventTypeSchema>;

export const TIMELINE_IMPORTANCE_LEVELS = ["low", "medium", "high", "key"] as const;

export const TimelineImportanceSchema = z.enum(TIMELINE_IMPORTANCE_LEVELS);

export type TimelineImportance = z.infer<typeof TimelineImportanceSchema>;

export const TimelineRelationTypeSchema = z.enum(["follows_from", "foreshadows", "related"]);

export type TimelineRelationType = z.infer<typeof TimelineRelationTypeSchema>;

export const TimelineThreadStatusSchema = z.enum(["open", "resolved"]);

export type TimelineThreadStatus = z.infer<typeof TimelineThreadStatusSchema>;

export const TimelineRelationDirectionSchema = z.enum(["incoming", "outgoing"]);

export type TimelineRelationDirection = z.infer<typeof TimelineRelationDirectionSchema>;

export const TimelineEventSortSchema = z.enum([
  "book_order",
  "timeline_order",
  "importance",
  "newest",
  "oldest",
]);

export type TimelineEventSort = z.infer<typeof TimelineEventSortSchema>;

export const TimelineDeleteStrategySchema = z.enum(["move", "delete"]);

export type TimelineDeleteStrategy = z.infer<typeof TimelineDeleteStrategySchema>;

export const TimelineReorderScopeSchema = z.enum(["book", "timeline"]);

export type TimelineReorderScope = z.infer<typeof TimelineReorderScopeSchema>;

const parseCsvList = (raw: unknown): string[] | undefined => {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  const parts = (Array.isArray(raw) ? raw : [raw])
    .flatMap((value) => String(value).split(","))
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return parts.length === 0 ? undefined : parts;
};

const multiEnumQuery = <ItemSchema extends z.ZodType>(item: ItemSchema) =>
  z.preprocess(parseCsvList, z.array(item).optional());

export const CreateTimelineInputSchema = z.object({
  colorKey: TimelineColorKeySchema.optional(),
  description: z.string().trim().max(TIMELINE_INPUT_LIMITS.descriptionMax).nullish(),
  name: z.string().trim().min(TIMELINE_INPUT_LIMITS.nameMin).max(TIMELINE_INPUT_LIMITS.nameMax),
});

export type CreateTimelineInput = z.infer<typeof CreateTimelineInputSchema>;

export const UpdateTimelineInputSchema = z.object({
  colorKey: TimelineColorKeySchema.optional(),
  description: z.string().trim().max(TIMELINE_INPUT_LIMITS.descriptionMax).nullish(),
  name: z
    .string()
    .trim()
    .min(TIMELINE_INPUT_LIMITS.nameMin)
    .max(TIMELINE_INPUT_LIMITS.nameMax)
    .optional(),
});

export type UpdateTimelineInput = z.infer<typeof UpdateTimelineInputSchema>;

export const ReorderTimelinesInputSchema = z
  .object({
    afterTimelineId: z.string().uuid().optional(),
    beforeTimelineId: z.string().uuid().optional(),
    expectedUpdatedAt: z.iso.datetime(),
    timelineId: z.string().uuid(),
  })
  .refine((value) => value.afterTimelineId !== undefined || value.beforeTimelineId !== undefined, {
    message: "afterTimelineId or beforeTimelineId is required",
    path: ["afterTimelineId"],
  });

export type ReorderTimelinesInput = z.infer<typeof ReorderTimelinesInputSchema>;

export const SetDefaultTimelineInputSchema = z.object({
  expectedUpdatedAt: z.iso.datetime().optional(),
});

export type SetDefaultTimelineInput = z.infer<typeof SetDefaultTimelineInputSchema>;

export const DeleteTimelineQuerySchema = z.object({
  expectedEventCount: z.coerce.number().int().nonnegative().optional(),
  strategy: TimelineDeleteStrategySchema.optional(),
  targetTimelineId: z.string().uuid().optional(),
});

export type DeleteTimelineQuery = z.infer<typeof DeleteTimelineQuerySchema>;

export const TimelineImpactChangedDetailsSchema = z.object({
  eventCount: CountSchema,
});

export type TimelineImpactChangedDetails = z.infer<typeof TimelineImpactChangedDetailsSchema>;

export const CreateTimelineEventInputSchema = z.object({
  chapter: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.chapterMax).nullish(),
  description: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.descriptionMax).nullish(),
  eventType: TimelineEventTypeSchema.default("main"),
  importance: TimelineImportanceSchema.default("medium"),
  isSpoiler: z.boolean().default(false),
  location: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.locationMax).nullish(),
  pageNumber: z.coerce.number().int().positive().max(TIMELINE_EVENT_PAGE_MAX).nullish(),
  personalNote: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax).nullish(),
  resolvedByEventId: z.string().uuid().nullish(),
  storyTime: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.storyTimeMax).nullish(),
  summary: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.summaryMax).nullish(),
  threadStatus: TimelineThreadStatusSchema.nullish(),
  timelineId: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(TIMELINE_EVENT_INPUT_LIMITS.titleMin)
    .max(TIMELINE_EVENT_INPUT_LIMITS.titleMax),
});

export type CreateTimelineEventInput = z.infer<typeof CreateTimelineEventInputSchema>;

export const UpdateTimelineEventInputSchema = z.object({
  chapter: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.chapterMax).nullish(),
  description: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.descriptionMax).nullish(),
  eventType: TimelineEventTypeSchema.optional(),
  importance: TimelineImportanceSchema.optional(),
  isSpoiler: z.boolean().optional(),
  location: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.locationMax).nullish(),
  pageNumber: z.coerce.number().int().positive().max(TIMELINE_EVENT_PAGE_MAX).nullish(),
  personalNote: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.personalNoteMax).nullish(),
  resolvedByEventId: z.string().uuid().nullish(),
  storyTime: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.storyTimeMax).nullish(),
  summary: z.string().trim().max(TIMELINE_EVENT_INPUT_LIMITS.summaryMax).nullish(),
  threadStatus: TimelineThreadStatusSchema.nullish(),
  title: z
    .string()
    .trim()
    .min(TIMELINE_EVENT_INPUT_LIMITS.titleMin)
    .max(TIMELINE_EVENT_INPUT_LIMITS.titleMax)
    .optional(),
});

export type UpdateTimelineEventInput = z.infer<typeof UpdateTimelineEventInputSchema>;

export const ReorderTimelineEventInputSchema = z
  .object({
    afterEventId: z.string().uuid().optional(),
    beforeEventId: z.string().uuid().optional(),
    expectedUpdatedAt: z.iso.datetime(),
    scope: TimelineReorderScopeSchema,
  })
  .refine((value) => value.afterEventId !== undefined || value.beforeEventId !== undefined, {
    message: "afterEventId or beforeEventId is required",
    path: ["afterEventId"],
  });

export type ReorderTimelineEventInput = z.infer<typeof ReorderTimelineEventInputSchema>;

export const MoveTimelineEventInputSchema = z.object({
  afterEventId: z.string().uuid().optional(),
  beforeEventId: z.string().uuid().optional(),
  expectedUpdatedAt: z.iso.datetime().optional(),
  targetTimelineId: z.string().uuid(),
});

export type MoveTimelineEventInput = z.infer<typeof MoveTimelineEventInputSchema>;

export const CreateEventRelationInputSchema = z.object({
  relationType: TimelineRelationTypeSchema,
  targetEventId: z.string().uuid(),
});

export type CreateEventRelationInput = z.infer<typeof CreateEventRelationInputSchema>;

const timelineRevealQueryFields = {
  revealAll: BooleanQuerySchema.optional(),
  revealTimelineId: z.string().uuid().optional(),
};

export const TimelineEventsQuerySchema = z.object({
  eventType: multiEnumQuery(TimelineEventTypeSchema),
  importance: multiEnumQuery(TimelineImportanceSchema),
  important: BooleanQuerySchema.optional(),
  keyOnly: BooleanQuerySchema.optional(),
  ...paginationQueryFields({ pageSizeDefault: EVENTS_DEFAULT_PAGE_SIZE }),
  recap: BooleanQuerySchema.optional(),
  ...timelineRevealQueryFields,
  search: z.string().trim().max(EVENT_SEARCH_MAX).optional(),
  sort: TimelineEventSortSchema.default("book_order"),
  timelineId: z.string().uuid().optional(),
  unresolved: BooleanQuerySchema.optional(),
  withoutChapter: BooleanQuerySchema.optional(),
});

export type TimelineEventsQuery = z.infer<typeof TimelineEventsQuerySchema>;

export const TimelineOverviewQuerySchema = z.object(timelineRevealQueryFields);

export type TimelineOverviewQuery = z.infer<typeof TimelineOverviewQuerySchema>;

export const TimelineRevealQuerySchema = z.object(timelineRevealQueryFields);

export type TimelineRevealQuery = z.infer<typeof TimelineRevealQuerySchema>;

export const TimelineViewSchema = z.object({
  colorKey: TimelineColorKeySchema.nullable(),
  createdAt: z.string(),
  description: z.string().nullable(),
  eventsCount: z.number().int().nonnegative(),
  id: z.string(),
  isDefault: z.boolean(),
  name: z.string().nullable(),
  position: z.number().int(),
  slot: z.number().int().positive(),
  updatedAt: z.string(),
});

export type TimelineView = z.infer<typeof TimelineViewSchema>;

export const TimelineListViewSchema = z.object({
  timelines: z.array(TimelineViewSchema),
});

export type TimelineListView = z.infer<typeof TimelineListViewSchema>;

export const TimelineEventPreviewSchema = z.object({
  bookId: z.string().nullable().default(null),
  bookOrder: z.number().int(),
  chapter: z.string().nullable(),
  id: z.string(),
  isSpoiler: z.boolean().default(true),
  pageNumber: z.number().int().nullable(),
  timelineId: z.string(),
  timelineName: z.string().nullable(),
  timelineSlot: z.number().int().positive(),
  title: z.string(),
  updatedAt: z.string(),
});

export type TimelineEventPreview = z.infer<typeof TimelineEventPreviewSchema>;

export const TimelineEventGuardSchema = z.object({
  bookId: z.string(),
  isSpoiler: z.boolean(),
  pageNumber: z.number().int().nullable(),
  timelineId: z.string(),
  updatedAt: z.string(),
});

export type TimelineEventGuard = z.infer<typeof TimelineEventGuardSchema>;

export const TimelineEventViewSchema = z.object({
  bookId: z.string(),
  bookOrder: z.number().int(),
  chapter: z.string().nullable(),
  createdAt: z.string(),
  description: z.string().nullable(),
  eventType: TimelineEventTypeSchema,
  id: z.string(),
  importance: TimelineImportanceSchema,
  isSpoiler: z.boolean(),
  location: z.string().nullable(),
  pageNumber: z.number().int().nullable(),
  personalNote: z.string().nullable(),
  resolvedByEventId: z.string().nullable(),
  resolvedByGuard: TimelineEventGuardSchema.nullable().default(null),
  storyTime: z.string().nullable(),
  summary: z.string().nullable(),
  threadStatus: TimelineThreadStatusSchema.nullable(),
  timelineColorKey: TimelineColorKeySchema.nullable(),
  timelineId: z.string(),
  timelineName: z.string().nullable(),
  timelineOrder: z.number().int(),
  timelineSlot: z.number().int().positive(),
  title: z.string(),
  updatedAt: z.string(),
});

export type TimelineEventView = z.infer<typeof TimelineEventViewSchema>;

export const TimelineEventRelationEntrySchema = z.object({
  direction: TimelineRelationDirectionSchema,
  event: TimelineEventPreviewSchema,
  id: z.string(),
  relationType: TimelineRelationTypeSchema,
});

export type TimelineEventRelationEntry = z.infer<typeof TimelineEventRelationEntrySchema>;

export const TimelineEventRelationsViewSchema = z.object({
  incoming: z.array(TimelineEventRelationEntrySchema),
  outgoing: z.array(TimelineEventRelationEntrySchema),
});

export type TimelineEventRelationsView = z.infer<typeof TimelineEventRelationsViewSchema>;

export const TimelineEventDetailViewSchema = TimelineEventViewSchema.extend({
  relations: TimelineEventRelationsViewSchema,
  resolvedBy: TimelineEventPreviewSchema.nullable(),
  resolves: z.array(TimelineEventPreviewSchema),
});

export type TimelineEventDetailView = z.infer<typeof TimelineEventDetailViewSchema>;

export const CreatedEventRelationViewSchema = z.object({
  createdAt: z.string(),
  id: z.string(),
  relationType: TimelineRelationTypeSchema,
  sourceEventId: z.string(),
  target: TimelineEventPreviewSchema,
  targetEventId: z.string(),
});

export type CreatedEventRelationView = z.infer<typeof CreatedEventRelationViewSchema>;

export const PaginatedTimelineEventsSchema = createPaginatedSchema(TimelineEventViewSchema);

export const TimelineSummaryEntrySchema = z.object({
  eventsCount: z.number().int().nonnegative(),
  timelineId: z.string(),
});

export type TimelineSummaryEntry = z.infer<typeof TimelineSummaryEntrySchema>;

export const TimelineSummaryViewSchema = z.object({
  timelines: z.array(TimelineSummaryEntrySchema),
  totalEvents: z.number().int().nonnegative(),
});

export type TimelineSummaryView = z.infer<typeof TimelineSummaryViewSchema>;

export const TimelineTypeDistributionSchema = z.object({
  count: z.number().int().nonnegative(),
  eventType: TimelineEventTypeSchema,
});

export const TimelineImportanceDistributionSchema = z.object({
  count: z.number().int().nonnegative(),
  importance: TimelineImportanceSchema,
});

export const TimelineLineDistributionSchema = z.object({
  colorKey: TimelineColorKeySchema.nullable(),
  count: z.number().int().nonnegative(),
  slot: z.number().int().positive(),
  timelineId: z.string(),
  timelineName: z.string().nullable(),
});

export const TimelineChapterDensitySchema = z.object({
  chapter: z.string().nullable(),
  count: z.number().int().nonnegative(),
});

export const TIMELINE_READER_STATES = ["comparable", "finished", "not_started", "unknown"] as const;

export const TimelineReaderStateSchema = z.enum(TIMELINE_READER_STATES);

export type TimelineReaderState = z.infer<typeof TimelineReaderStateSchema>;

export const TimelineEventPositionStatusSchema = z.enum(["future", "reached", "unknown"]);

export type TimelineEventPositionStatus = z.infer<typeof TimelineEventPositionStatusSchema>;

export const TimelineReadingPositionSchema = z.object({
  currentPage: z.number().int().nullable(),
  guardDefault: z.boolean(),
  isDnf: z.boolean().default(false),
  positionKnown: z.boolean(),
  state: TimelineReaderStateSchema.default("unknown"),
});

export type TimelineReadingPosition = z.infer<typeof TimelineReadingPositionSchema>;

export function resolveTimelineReadingPosition({
  currentPage,
  pagesCount,
  readingStatus,
}: {
  currentPage: Nullable<number>;
  pagesCount: Nullable<number>;
  readingStatus: ReadingStatus;
}): TimelineReadingPosition {
  const state = resolveTimelineReaderState({ currentPage, pagesCount, readingStatus });
  const comparablePage = state === "comparable" ? currentPage : null;
  return {
    currentPage: comparablePage,
    guardDefault: true,
    isDnf: readingStatus === "dnf",
    positionKnown: comparablePage !== null,
    state,
  };
}

export function timelineEventPositionStatus({
  pageNumber,
  reader,
}: {
  pageNumber: Nullable<number>;
  reader: Pick<TimelineReadingPosition, "currentPage" | "state">;
}): TimelineEventPositionStatus {
  switch (reader.state) {
    case "comparable":
      if (pageNumber === null || reader.currentPage === null) {
        return "unknown";
      }
      return pageNumber <= reader.currentPage ? "reached" : "future";
    case "finished":
      return "reached";
    case "not_started":
      return "future";
    case "unknown":
      return "unknown";
  }
}

function isComparableReaderPage({
  currentPage,
  pagesCount,
}: {
  currentPage: Nullable<number>;
  pagesCount: Nullable<number>;
}): boolean {
  if (currentPage === null || !Number.isSafeInteger(currentPage) || currentPage < 0) {
    return false;
  }
  return pagesCount === null || currentPage <= pagesCount;
}

function resolveTimelineReaderState({
  currentPage,
  pagesCount,
  readingStatus,
}: {
  currentPage: Nullable<number>;
  pagesCount: Nullable<number>;
  readingStatus: ReadingStatus;
}): TimelineReaderState {
  switch (readingStatus) {
    case "dnf":
    case "paused":
    case "reading":
    case "rereading":
      return isComparableReaderPage({ currentPage, pagesCount }) ? "comparable" : "unknown";
    case "finished":
      return "finished";
    case "not_started":
    case "want_to_read":
      return "not_started";
  }
}

export const TimelineOverviewViewSchema = z.object({
  byImportance: z.array(TimelineImportanceDistributionSchema),
  byTimeline: z.array(TimelineLineDistributionSchema),
  byType: z.array(TimelineTypeDistributionSchema),
  chapterDensity: z.array(TimelineChapterDensitySchema),
  eventsAfterPosition: z.number().int().nonnegative(),
  eventsBeforePosition: z.number().int().nonnegative(),
  eventsUnknownPosition: z.number().int().nonnegative(),
  readingPosition: TimelineReadingPositionSchema,
  resolvedCount: z.number().int().nonnegative(),
  totalEvents: z.number().int().nonnegative(),
  unresolvedCount: z.number().int().nonnegative(),
});

export type TimelineOverviewView = z.infer<typeof TimelineOverviewViewSchema>;

export const TIMELINE_LOCATION_USAGE_MAX = 200;

export const TimelineLocationUsageViewSchema = z.object({
  count: CountSchema,
  location: z.string(),
});

export type TimelineLocationUsageView = z.infer<typeof TimelineLocationUsageViewSchema>;

export const TimelineLocationsViewSchema = z.object({
  locations: z.array(TimelineLocationUsageViewSchema),
});

export type TimelineLocationsView = z.infer<typeof TimelineLocationsViewSchema>;

export const TimelineDeletionResultSchema = TrashDeletionResultSchema.extend({
  timelineId: z.string(),
});

export type TimelineDeletionResult = z.infer<typeof TimelineDeletionResultSchema>;

export const TrashedTimelineViewSchema = z.object({
  bookTitle: z.string(),
  deletedAt: z.iso.datetime(),
  eventCount: z.number().int(),
  id: z.string(),
  name: z.string(),
  purgeAt: z.iso.datetime(),
});

export type TrashedTimelineView = z.infer<typeof TrashedTimelineViewSchema>;

export const TrashedTimelinesQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: TRASH_PAGE_SIZE_DEFAULT }),
});

export type TrashedTimelinesQuery = z.infer<typeof TrashedTimelinesQuerySchema>;

export const PaginatedTrashedTimelinesSchema = createPaginatedSchema(TrashedTimelineViewSchema);

export type PaginatedTrashedTimelines = z.infer<typeof PaginatedTrashedTimelinesSchema>;
