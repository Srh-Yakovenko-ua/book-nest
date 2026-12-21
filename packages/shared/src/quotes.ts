import { isAfter, parseISO } from "date-fns";
import { z } from "zod";

import { BooleanQuerySchema, createPaginatedSchema, paginationQueryFields } from "./common.js";
import { CountSchema, isoDay, queryStringArray } from "./internal.js";
import { MediaViewSchema } from "./media.js";
import { TRASH_PAGE_SIZE_DEFAULT, TrashDeletionResultSchema } from "./trash.js";

export const QUOTE_INPUT_LIMITS = {
  chapterMax: 80,
  commentMax: 500,
  pageMax: 10000,
  pageMin: 1,
  searchMax: 100,
  textMax: 1000,
} as const;

export const QUOTE_PAGE_MAX = QUOTE_INPUT_LIMITS.pageMax;
const QUOTES_DEFAULT_PAGE_SIZE = 12;

export const QuoteTextSchema = z
  .string()
  .trim()
  .min(1, "Quote text is required")
  .max(QUOTE_INPUT_LIMITS.textMax, "Quote text must be at most 1000 characters long");

export const QuoteChapterSchema = z
  .string()
  .trim()
  .max(QUOTE_INPUT_LIMITS.chapterMax, "Chapter must be at most 80 characters long");

export const QuoteCommentSchema = z
  .string()
  .trim()
  .max(QUOTE_INPUT_LIMITS.commentMax, "Comment must be at most 500 characters long");

export const QuotePageSchema = z.coerce
  .number()
  .int("Page must be a whole number")
  .min(QUOTE_INPUT_LIMITS.pageMin, "Page must be greater than 0")
  .max(QUOTE_INPUT_LIMITS.pageMax, "Page must be at most 10000");

export const QUOTE_CREATE_INTENT_POLICY = {
  futureSkew: { minutes: 5 },
  lifetime: { hours: 24 },
} as const;

export const QUOTE_CREATE_ERROR_CODES = {
  intentExpired: "quote_create_intent_expired",
  intentMismatch: "quote_create_intent_mismatch",
  intentUnavailable: "quote_create_intent_unavailable",
} as const;

export const QuoteCreateExpiredDetailsSchema = z.object({
  serverTime: z.iso.datetime(),
});

export type QuoteCreateExpiredDetails = z.infer<typeof QuoteCreateExpiredDetailsSchema>;

export const QuoteCreateIntentSchema = z.object({
  id: z.uuid().describe("Made once per explicit submit and reused by every retry of that submit."),
  issuedAt: z.iso
    .datetime()
    .describe(
      "When the reader submitted the quote. It stays the same for every retry and fixes the end of the replay window.",
    ),
});

export type QuoteCreateIntent = z.infer<typeof QuoteCreateIntentSchema>;

export const CreateQuoteInputSchema = z.object({
  chapter: QuoteChapterSchema.nullish(),
  comment: QuoteCommentSchema.nullish(),
  createIntent: QuoteCreateIntentSchema.optional().describe(
    "Makes the create safe to repeat: the same intent with the same payload returns the quote it already created.",
  ),
  isFavorite: z.boolean().default(false),
  isSpoiler: z.boolean().default(false),
  page: QuotePageSchema.nullish(),
  text: QuoteTextSchema,
});

export type CreateQuoteInput = z.infer<typeof CreateQuoteInputSchema>;

export const UpdateQuoteInputSchema = z.object({
  chapter: QuoteChapterSchema.nullish(),
  comment: QuoteCommentSchema.nullish(),
  isFavorite: z.boolean().optional(),
  isSpoiler: z.boolean().optional(),
  page: QuotePageSchema.nullish(),
  text: QuoteTextSchema.optional(),
});

export type UpdateQuoteInput = z.infer<typeof UpdateQuoteInputSchema>;

export const QuoteFilterSchema = z.enum([
  "all",
  "no_spoiler",
  "with_spoiler",
  "favorites",
  "with_comment",
  "without_comment",
]);

export type QuoteFilter = z.infer<typeof QuoteFilterSchema>;

export const QuoteSortSchema = z.enum([
  "newest",
  "oldest",
  "book_title",
  "book_author",
  "page",
  "favorites_first",
  "no_spoiler_first",
  "with_spoiler_first",
]);

export type QuoteSort = z.infer<typeof QuoteSortSchema>;

export const QuoteSearchScopeSchema = z.enum(["quotes_and_book", "quotes"]);

export type QuoteSearchScope = z.infer<typeof QuoteSearchScopeSchema>;

const CREATED_RANGE_MESSAGE = "createdFrom must not be later than createdTo";

const quotesDatasetQueryFields = {
  author: queryStringArray(z.uuid()),
  book: queryStringArray(z.uuid()),
  bookId: z.uuid().optional(),
  createdFrom: isoDay().optional(),
  createdTo: isoDay().optional(),
  includeHiddenSearch: BooleanQuerySchema.optional().describe(
    "Own quotes archive opt-in, off by default: when true a quote marked as a spoiler may also match q by its own text, comment or chapter. It never widens the scope, the filters, the counts by hidden values or the sort.",
  ),
  q: z
    .string()
    .trim()
    .max(QUOTE_INPUT_LIMITS.searchMax)
    .optional()
    .describe(
      "Search text. A quote marked as a spoiler matches only by its book metadata or its page, never by its own text, comment or chapter, unless includeHiddenSearch is set.",
    ),
  searchIn: QuoteSearchScopeSchema.default(QuoteSearchScopeSchema.enum.quotes_and_book),
};

function refineCreatedRange(
  value: { createdFrom?: string | undefined; createdTo?: string | undefined },
  context: z.RefinementCtx,
): void {
  const { createdFrom, createdTo } = value;
  if (createdFrom === undefined || createdTo === undefined) {
    return;
  }
  if (!isAfter(parseISO(createdFrom), parseISO(createdTo))) {
    return;
  }
  context.addIssue({
    code: "custom",
    message: CREATED_RANGE_MESSAGE,
    path: ["createdFrom"],
  });
}

export const QuotesQuerySchema = z
  .object({
    ...quotesDatasetQueryFields,
    filter: QuoteFilterSchema.default("all"),
    ...paginationQueryFields({ pageSizeDefault: QUOTES_DEFAULT_PAGE_SIZE }),
    sort: QuoteSortSchema.default("newest"),
  })
  .superRefine(refineCreatedRange);

export type QuotesQuery = z.infer<typeof QuotesQuerySchema>;

export function toQuoteBookIds(query: {
  book?: string[] | undefined;
  bookId?: string | undefined;
}): string[] | undefined {
  const { book, bookId } = query;
  if (book === undefined && bookId === undefined) {
    return undefined;
  }
  return [...new Set([...(book ?? []), ...(bookId === undefined ? [] : [bookId])])];
}

export const QuoteBookPreviewSchema = z.object({
  cover: MediaViewSchema.nullable(),
  firstAuthorName: z.string(),
  id: z.string(),
  title: z.string(),
});

export type QuoteBookPreview = z.infer<typeof QuoteBookPreviewSchema>;

export const QuoteViewSchema = z.object({
  book: QuoteBookPreviewSchema,
  bookId: z.string(),
  chapter: z.string().nullable(),
  comment: z.string().nullable(),
  createdAt: z.string(),
  id: z.string(),
  isFavorite: z.boolean(),
  isSpoiler: z.boolean(),
  page: z.number().int().nullable(),
  text: z.string(),
  updatedAt: z.string(),
});

export type QuoteView = z.infer<typeof QuoteViewSchema>;

export const QuoteCreateIntentStatusSchema = z.discriminatedUnion("status", [
  z.object({ quote: QuoteViewSchema, status: z.literal("committed") }),
  z.object({ status: z.literal("unknown") }),
  z.object({ status: z.literal("expired") }),
  z.object({ status: z.literal("unavailable") }),
]);

export type QuoteCreateIntentStatus = z.infer<typeof QuoteCreateIntentStatusSchema>;

export const PaginatedQuotesSchema = createPaginatedSchema(QuoteViewSchema);

export const QuotesSummaryBookSchema = z.object({
  leadersCount: z.number().int().positive(),
  quotesCount: z.number().int().nonnegative(),
  title: z.string().nullable(),
});

export type QuotesSummaryBook = z.infer<typeof QuotesSummaryBookSchema>;

export const QuotesSummaryAuthorSchema = z.object({
  leadersCount: z.number().int().positive(),
  name: z.string().nullable(),
  quotesCount: z.number().int().nonnegative(),
});

export type QuotesSummaryAuthor = z.infer<typeof QuotesSummaryAuthorSchema>;

export const QuotesSummaryViewSchema = z.object({
  averageQuotesPerQuotedBook: z.number().nonnegative().nullable(),
  favoritesCount: z.number().int().nonnegative(),
  quotedBooksCount: z.number().int().nonnegative(),
  spoilerCount: z.number().int().nonnegative(),
  topAuthor: QuotesSummaryAuthorSchema.nullable(),
  topBook: QuotesSummaryBookSchema.nullable(),
  totalCount: z.number().int().nonnegative(),
  withCommentCount: z.number().int().nonnegative(),
  withoutSpoilerCount: z.number().int().nonnegative(),
});

export type QuotesSummaryView = z.infer<typeof QuotesSummaryViewSchema>;

export const QuotesFacetsQuerySchema = z
  .object(quotesDatasetQueryFields)
  .superRefine(refineCreatedRange);

export type QuotesFacetsQuery = z.infer<typeof QuotesFacetsQuerySchema>;

export const QuoteAuthorFacetSchema = z.object({
  count: CountSchema,
  id: z.string(),
  name: z.string(),
});

export type QuoteAuthorFacet = z.infer<typeof QuoteAuthorFacetSchema>;

export const QuoteBookFacetSchema = z.object({
  count: CountSchema,
  id: z.string(),
  title: z.string(),
});

export type QuoteBookFacet = z.infer<typeof QuoteBookFacetSchema>;

export const QuotesFacetsViewSchema = z.object({
  authors: z
    .array(QuoteAuthorFacetSchema)
    .describe(
      "Authors of books holding a quote of the scope, with how many quotes each one carries. The list answers to every dataset filter except the selected authors, so picking one author never makes another disappear.",
    ),
  books: z
    .array(QuoteBookFacetSchema)
    .describe(
      "Books holding a quote of the scope, with their quote counts. The list answers to every dataset filter except the selected books, so picking one book never makes another disappear.",
    ),
  favoritesCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Quotes of the scope that are marked as favorite."),
  spoilerCount: z.number().int().nonnegative().describe("Quotes of the scope marked as a spoiler."),
  totalCount: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Quotes in the scope. The scope answers to the dataset parameters only, never to the primary filter or to pagination, so picking one quick filter never moves the number shown on another one.",
    ),
  withCommentCount: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Quotes of the scope not marked as a spoiler that carry a comment; a spoiler quote keeps its comment hidden and counts in neither comment bucket.",
    ),
  withoutCommentCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Quotes of the scope not marked as a spoiler that carry no comment."),
  withoutSpoilerCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Quotes of the scope that are not marked as a spoiler."),
});

export type QuotesFacetsView = z.infer<typeof QuotesFacetsViewSchema>;

export const QuoteDeletionResultSchema = TrashDeletionResultSchema.extend({
  quoteId: z.string(),
});

export type QuoteDeletionResult = z.infer<typeof QuoteDeletionResultSchema>;

export const TrashedQuoteViewSchema = z.object({
  bookTitle: z.string(),
  deletedAt: z.iso.datetime(),
  id: z.string(),
  purgeAt: z.iso.datetime(),
  text: z.string(),
});

export type TrashedQuoteView = z.infer<typeof TrashedQuoteViewSchema>;

export const TrashedQuotesQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: TRASH_PAGE_SIZE_DEFAULT }),
});

export type TrashedQuotesQuery = z.infer<typeof TrashedQuotesQuerySchema>;

export const PaginatedTrashedQuotesSchema = createPaginatedSchema(TrashedQuoteViewSchema);

export type PaginatedTrashedQuotes = z.infer<typeof PaginatedTrashedQuotesSchema>;

export const PostFinishQuotesViewSchema = z.object({
  book: QuoteBookPreviewSchema,
  favoritesCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Quotes of the book the reader marked as favorite."),
  finishedAt: isoDay().describe("The day the reading cycle was finished."),
  quotesCount: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Active quotes of the book, spoilers included, matching what the book-only quotes destination lists.",
    ),
  readingCycleId: z
    .uuid()
    .describe("The reading cycle this recap belongs to, and the key the review mutation takes."),
  withCommentCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Quotes of the book carrying a comment."),
});

export type PostFinishQuotesView = z.infer<typeof PostFinishQuotesViewSchema>;

export const QuotesOverviewViewSchema = z.object({
  memoryQuote: QuoteViewSchema.nullable().describe(
    "An older quote of the reader, picked once per local day, or null while the archive holds fewer than two rediscoverable quotes.",
  ),
  postFinish: PostFinishQuotesViewSchema.nullable().describe(
    "The recap of a book finished within the last 30 days whose quotes the reader has not reviewed yet, or null when no reading cycle qualifies.",
  ),
});

export type QuotesOverviewView = z.infer<typeof QuotesOverviewViewSchema>;

export const QuoteRediscoveryImpressionInputSchema = z.object({
  quoteId: z.uuid(),
});

export type QuoteRediscoveryImpressionInput = z.infer<typeof QuoteRediscoveryImpressionInputSchema>;

export const QuotePostFinishReviewInputSchema = z.object({
  readingCycleId: z.uuid(),
});

export type QuotePostFinishReviewInput = z.infer<typeof QuotePostFinishReviewInputSchema>;
