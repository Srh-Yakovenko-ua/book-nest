import { z } from "zod";

import type { ReadingStatus } from "./book-enums.js";

import {
  BookFormatSchema,
  BookTypeSchema,
  OwnershipStatusSchema,
  ReadingStatusSchema,
} from "./book-enums.js";
import {
  collapseHorizontalSpaces,
  collapseSpaces,
  createPaginatedSchema,
  LIST_PAGE_SIZE_MAX,
  paginationQueryFields,
} from "./common.js";
import { GenreKeySchema } from "./genres.js";
import { NoHtmlString, queryStringArray, ratingBound } from "./internal.js";
import { MediaViewSchema } from "./media.js";
import { TaxonomySearchPaginationQuerySchema } from "./taxonomy.js";
import { TRASH_PAGE_SIZE_DEFAULT, TrashDeletionResultSchema } from "./trash.js";

export const LIST_INPUT_LIMITS = {
  bulkBookIdsMax: LIST_PAGE_SIZE_MAX,
  descriptionMax: 300,
  nameMax: 80,
  nameMin: 2,
  newListsMax: 20,
} as const;

export const LIST_NAME_MAX = LIST_INPUT_LIMITS.nameMax;

export const ListNameSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.min(LIST_INPUT_LIMITS.nameMin, "List name must be at least 2 characters long").max(
      LIST_INPUT_LIMITS.nameMax,
      "List name must be at most 80 characters long",
    ),
  );

export const ListDescriptionSchema = z
  .string()
  .transform(collapseHorizontalSpaces)
  .pipe(
    NoHtmlString.max(
      LIST_INPUT_LIMITS.descriptionMax,
      "Description must be at most 300 characters long",
    ),
  );

export const NewListInputSchema = z.object({
  description: ListDescriptionSchema.optional(),
  name: ListNameSchema,
});

export type NewListInput = z.infer<typeof NewListInputSchema>;

const EMPTY_LIST_UPDATE_MESSAGE = "Provide a name or a description to update";

export const UpdateListInputSchema = z
  .object({
    description: ListDescriptionSchema.nullable().optional(),
    name: ListNameSchema.optional(),
  })
  .refine((input) => input.name !== undefined || input.description !== undefined, {
    error: EMPTY_LIST_UPDATE_MESSAGE,
    path: ["name"],
  });

export type UpdateListInput = z.infer<typeof UpdateListInputSchema>;

export const BookListViewSchema = z.object({
  description: z.string().nullable(),
  id: z.string(),
  name: z.string(),
});

export type BookListView = z.infer<typeof BookListViewSchema>;

export const CustomListCardSchema = z.object({
  bookCount: z.number(),
  createdAt: z.string(),
  description: z.string().nullable(),
  id: z.string(),
  name: z.string(),
  previewCovers: z.array(MediaViewSchema),
  updatedAt: z.string(),
});

export type CustomListCard = z.infer<typeof CustomListCardSchema>;

export const PaginatedCustomListsSchema = createPaginatedSchema(CustomListCardSchema);

export const ListsSummaryViewSchema = z.object({
  attentionTotal: z.number().int().nonnegative().optional(),
  averageBooksPerList: z.number().int().nonnegative(),
  emptyListCount: z.number().int().nonnegative(),
  largestListBookCount: z.number().int().nonnegative(),
  listsWithBooksCount: z.number().int().nonnegative(),
  maxListsPerBook: z.number().int().nonnegative(),
  multiListBookCount: z.number().int().nonnegative(),
  noDescriptionListCount: z.number().int().nonnegative(),
  staleListCount: z.number().int().nonnegative(),
  totalListCount: z.number().int().nonnegative(),
  totalMembershipCount: z.number().int().nonnegative(),
  uniqueBookCount: z.number().int().nonnegative(),
});

export type ListsSummaryView = z.infer<typeof ListsSummaryViewSchema>;

export const ListSortSchema = z.enum([
  "updated_desc",
  "created_desc",
  "created_asc",
  "title_asc",
  "title_desc",
  "books_count_desc",
  "books_count_asc",
]);

export type ListSort = z.infer<typeof ListSortSchema>;

export const LIST_STALE_MONTHS = 6;

export const ListFillFilterSchema = z.enum(["with_books", "empty"]);

export type ListFillFilter = z.infer<typeof ListFillFilterSchema>;

export const ListDescriptionFilterSchema = z.enum(["with_description", "without_description"]);

export type ListDescriptionFilter = z.infer<typeof ListDescriptionFilterSchema>;

export const ListSizeFilterSchema = z.enum(["small", "medium", "large", "huge"]);

export type ListSizeFilter = z.infer<typeof ListSizeFilterSchema>;

export const ListAttentionReasonSchema = z.enum(["empty", "no_description", "stale"]);

export type ListAttentionReason = z.infer<typeof ListAttentionReasonSchema>;

export const CustomListsQuerySchema = TaxonomySearchPaginationQuerySchema.extend({
  attention: ListAttentionReasonSchema.optional(),
  description: queryStringArray(ListDescriptionFilterSchema),
  fill: queryStringArray(ListFillFilterSchema),
  size: queryStringArray(ListSizeFilterSchema),
  sort: ListSortSchema.default("updated_desc"),
});

export type CustomListsQuery = z.infer<typeof CustomListsQuerySchema>;

export const ListBookSortSchema = z.enum([
  "position",
  "added_desc",
  "added_asc",
  "title_asc",
  "title_desc",
  "author_asc",
  "author_desc",
  "rating_desc",
  "rating_asc",
  "pages_desc",
  "pages_asc",
  "year_desc",
  "year_asc",
  "status_unread_first",
  "status_read_first",
]);

export type ListBookSort = z.infer<typeof ListBookSortSchema>;

export const ListBookTabSchema = z.enum(["all", "not_started", "reading", "finished"]);

export type ListBookTab = z.infer<typeof ListBookTabSchema>;

export const LIST_TAB_READING_STATUSES: Record<ListBookTab, ReadingStatus[] | undefined> = {
  all: undefined,
  finished: ["finished"],
  not_started: ["not_started", "want_to_read"],
  reading: ["reading", "rereading"],
};

export const CustomListBooksQuerySchema = TaxonomySearchPaginationQuerySchema.extend({
  author: queryStringArray(z.uuid()),
  bookType: BookTypeSchema.optional(),
  format: queryStringArray(BookFormatSchema),
  genre: queryStringArray(GenreKeySchema),
  hasRating: z.stringbool().optional(),
  inQueue: z.stringbool().optional(),
  isFavorite: z.stringbool().optional(),
  owner: queryStringArray(OwnershipStatusSchema),
  pagesMax: z.coerce.number().int().optional(),
  pagesMin: z.coerce.number().int().optional(),
  ratingMax: ratingBound().optional(),
  ratingMin: ratingBound().optional(),
  sort: ListBookSortSchema.default("position"),
  status: queryStringArray(ReadingStatusSchema),
  tab: ListBookTabSchema.default("all"),
}).superRefine((value, context) => {
  if (
    value.ratingMin !== undefined &&
    value.ratingMax !== undefined &&
    value.ratingMin > value.ratingMax
  ) {
    context.addIssue({
      code: "custom",
      message: "ratingMin must not exceed ratingMax",
      path: ["ratingMin"],
    });
  }

  if (
    value.pagesMin !== undefined &&
    value.pagesMax !== undefined &&
    value.pagesMin > value.pagesMax
  ) {
    context.addIssue({
      code: "custom",
      message: "pagesMin must not exceed pagesMax",
      path: ["pagesMin"],
    });
  }
});

export type CustomListBooksQuery = z.infer<typeof CustomListBooksQuerySchema>;

export const ListFacetEntrySchema = z.object({
  count: z.number().int().positive(),
  id: z.string(),
  name: z.string(),
});

export const ListGenreFacetSchema = z.object({
  count: z.number().int().positive(),
  key: z.string(),
  name: z.string(),
});

export type ListGenreFacet = z.infer<typeof ListGenreFacetSchema>;

export const ListFacetsViewSchema = z.object({
  authors: z.array(ListFacetEntrySchema),
  genres: z.array(ListGenreFacetSchema),
});

export type ListFacetsView = z.infer<typeof ListFacetsViewSchema>;

export const RelatedListViewSchema = z.object({
  bookCount: z.number().int().nonnegative(),
  id: z.uuid(),
  name: z.string(),
  sharedCount: z.number().int().positive(),
});

export type RelatedListView = z.infer<typeof RelatedListViewSchema>;

export const ListRelatedViewSchema = z.object({
  lists: z.array(RelatedListViewSchema),
});

export type ListRelatedView = z.infer<typeof ListRelatedViewSchema>;

export const RemoveBooksFromListInputSchema = z.object({
  bookIds: z.array(z.uuid()).min(1).max(LIST_INPUT_LIMITS.bulkBookIdsMax),
});

export type RemoveBooksFromListInput = z.infer<typeof RemoveBooksFromListInputSchema>;

export const RemovedListMembershipSchema = z.object({
  bookId: z.string(),
  position: z.number().int().positive(),
  returnToken: z.string(),
});

export type RemovedListMembership = z.infer<typeof RemovedListMembershipSchema>;

export const ListMembershipUnchangedReasonSchema = z.enum(["already_absent", "unavailable"]);

export type ListMembershipUnchangedReason = z.infer<typeof ListMembershipUnchangedReasonSchema>;

export const UnchangedListMembershipSchema = z.object({
  bookId: z.string(),
  reason: ListMembershipUnchangedReasonSchema,
});

export type UnchangedListMembership = z.infer<typeof UnchangedListMembershipSchema>;

export const RemoveBooksFromListResultSchema = z.object({
  bookCount: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
  removedItems: z.array(RemovedListMembershipSchema),
  unchanged: z.array(UnchangedListMembershipSchema),
});

export type RemoveBooksFromListResult = z.infer<typeof RemoveBooksFromListResultSchema>;

export const LIST_RETURN_INPUT_LIMITS = {
  itemsMax: LIST_INPUT_LIMITS.bulkBookIdsMax,
  returnTokenMax: 128,
} as const;

export const ReturnBookToListItemSchema = z.object({
  bookId: z.uuid(),
  returnToken: z.string().min(1).max(LIST_RETURN_INPUT_LIMITS.returnTokenMax),
});

export type ReturnBookToListItem = z.infer<typeof ReturnBookToListItemSchema>;

export const ReturnBooksToListInputSchema = z
  .object({
    items: z.array(ReturnBookToListItemSchema).min(1).max(LIST_RETURN_INPUT_LIMITS.itemsMax),
  })
  .superRefine((value, context) => {
    const seenBookIds = new Set<string>();
    for (const [index, item] of value.items.entries()) {
      if (seenBookIds.has(item.bookId)) {
        context.addIssue({
          code: "custom",
          message: "A book can be returned only once per request",
          path: ["items", index, "bookId"],
        });
      }
      seenBookIds.add(item.bookId);
    }
  });

export type ReturnBooksToListInput = z.infer<typeof ReturnBooksToListInputSchema>;

export const ListReturnRejectionReasonSchema = z.enum([
  "capacity",
  "consumed",
  "expired",
  "stale",
  "unavailable",
]);

export type ListReturnRejectionReason = z.infer<typeof ListReturnRejectionReasonSchema>;

export const ReturnedListMembershipSchema = z.object({
  bookId: z.string(),
  position: z.number().int().positive(),
});

export type ReturnedListMembership = z.infer<typeof ReturnedListMembershipSchema>;

export const RejectedListReturnSchema = z.object({
  bookId: z.string(),
  reason: ListReturnRejectionReasonSchema,
});

export type RejectedListReturn = z.infer<typeof RejectedListReturnSchema>;

export const ReturnBooksToListResultSchema = z.object({
  alreadyPresent: z.array(z.object({ bookId: z.string() })),
  bookCount: z.number().int().nonnegative(),
  rejected: z.array(RejectedListReturnSchema),
  returned: z.array(ReturnedListMembershipSchema),
});

export type ReturnBooksToListResult = z.infer<typeof ReturnBooksToListResultSchema>;

export const ListBookRestorePositionSchema = z.object({
  bookId: z.uuid(),
  position: z.number().int().positive(),
});

export type ListBookRestorePosition = z.infer<typeof ListBookRestorePositionSchema>;

export const AddBooksToListInputSchema = z
  .object({
    bookIds: z.array(z.uuid()).min(1).max(LIST_INPUT_LIMITS.bulkBookIdsMax),
    positions: z
      .array(ListBookRestorePositionSchema)
      .max(LIST_INPUT_LIMITS.bulkBookIdsMax)
      .describe(
        "Former 1-based manual-order positions to restore books from bookIds at, clamped to the list size; books without one are appended",
      )
      .optional(),
  })
  .superRefine((value, context) => {
    const requestedIds = new Set(value.bookIds);
    const positionedIds = new Set<string>();
    for (const [index, restorePosition] of (value.positions ?? []).entries()) {
      if (!requestedIds.has(restorePosition.bookId)) {
        context.addIssue({
          code: "custom",
          message: "A restored position must belong to one of the added books",
          path: ["positions", index, "bookId"],
        });
      }
      if (positionedIds.has(restorePosition.bookId)) {
        context.addIssue({
          code: "custom",
          message: "A book can have only one restored position",
          path: ["positions", index, "bookId"],
        });
      }
      positionedIds.add(restorePosition.bookId);
    }
  });

export type AddBooksToListInput = z.infer<typeof AddBooksToListInputSchema>;

export const AddBooksToListResultSchema = z.object({
  added: z.number().int().nonnegative(),
  bookCount: z.number().int().nonnegative(),
});

export type AddBooksToListResult = z.infer<typeof AddBooksToListResultSchema>;

export const MoveListBookDirectionSchema = z.enum(["up", "down"]);

export type MoveListBookDirection = z.infer<typeof MoveListBookDirectionSchema>;

export const MoveListBookInputSchema = z.discriminatedUnion("kind", [
  z
    .object({
      direction: MoveListBookDirectionSchema,
      kind: z.literal("step"),
    })
    .strict(),
  z
    .object({
      kind: z.literal("index"),
      position: z.number().int().positive(),
    })
    .strict(),
]);

export type MoveListBookInput = z.infer<typeof MoveListBookInputSchema>;

export const BookListMembershipViewSchema = z.object({
  bookCount: z.number().int().nonnegative(),
  id: z.string(),
  isMember: z.boolean(),
  name: z.string(),
});

export type BookListMembershipView = z.infer<typeof BookListMembershipViewSchema>;

export const BookListsViewSchema = z.object({
  lists: z.array(BookListMembershipViewSchema),
});

export type BookListsView = z.infer<typeof BookListsViewSchema>;

const SET_BOOK_LISTS_MAX = LIST_PAGE_SIZE_MAX;

export const SetBookListsInputSchema = z.object({
  listIds: z.array(z.uuid()).max(SET_BOOK_LISTS_MAX),
  newLists: z.array(NewListInputSchema).max(LIST_INPUT_LIMITS.newListsMax).optional(),
});

export type SetBookListsInput = z.infer<typeof SetBookListsInputSchema>;

export const LIST_ERROR_CODES = {
  deleteActiveGoal: "list_delete_active_goal",
  deleteGoalStatusUnavailable: "list_delete_goal_status_unavailable",
} as const;

export const ListDeletionResultSchema = TrashDeletionResultSchema.extend({
  listId: z.string(),
});

export type ListDeletionResult = z.infer<typeof ListDeletionResultSchema>;

export const TrashedListViewSchema = z.object({
  bookCount: z.number().int(),
  deletedAt: z.iso.datetime(),
  id: z.string(),
  name: z.string(),
  purgeAt: z.iso.datetime(),
});

export type TrashedListView = z.infer<typeof TrashedListViewSchema>;

export const TrashedListsQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: TRASH_PAGE_SIZE_DEFAULT }),
});

export type TrashedListsQuery = z.infer<typeof TrashedListsQuerySchema>;

export const PaginatedTrashedListsSchema = createPaginatedSchema(TrashedListViewSchema);

export type PaginatedTrashedLists = z.infer<typeof PaginatedTrashedListsSchema>;
