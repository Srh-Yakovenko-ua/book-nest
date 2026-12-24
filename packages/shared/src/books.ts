import { z } from "zod";

import { BookAuthorRefSchema, BookAuthorsInputSchema } from "./authors.js";
import {
  ActiveShipmentStatusSchema,
  AgeCategorySchema,
  BookFormatSchema,
  BookFormatsSchema,
  BookLanguageSchema,
  BookPartNumberSchema,
  BookTypeSchema,
  BulkOwnershipTargetSchema,
  CurrencySchema,
  LoanDirectionSchema,
  OwnershipStatusSchema,
  ownershipStatusUsesLoan,
  QUEUE_PRIORITY_REASON_CUSTOM_TEXT_MAX,
  QueuePriorityReasonSchema,
  QueuePrioritySchema,
  ReadingStatusSchema,
} from "./book-enums.js";
import {
  collapseHorizontalSpaces,
  collapseSpaces,
  createPaginatedSchema,
  LIST_PAGE_SIZE_MAX,
  type Nullable,
  paginationQueryFields,
  type ValueOf,
} from "./common.js";
import { DELIVERY_SERVICE_LIMITS, DeliveryServiceSchema } from "./delivery-services.js";
import { DeliverySummaryViewSchema } from "./delivery-view.js";
import { BookGenresSchema, GenreKeySchema } from "./genres.js";
import {
  CancelReasonSchema,
  CountSchema,
  EXPECTED_DELIVERY_BEFORE_ORDER_MESSAGE,
  isExpectedNotBeforeOrder,
  NoHtmlString,
  notInFutureDate,
  OWNERSHIP_NOTE_MAX,
  OWNERSHIP_ORDER_NUMBER_MAX,
  OWNERSHIP_PRICE_MAX,
  OWNERSHIP_PRICE_MIN,
  OWNERSHIP_STORE_NAME_MAX,
  OWNERSHIP_STORE_URL_MAX,
  OwnershipNoteSchema,
  OwnershipOrderNumberSchema,
  OwnershipPriceSchema,
  OwnershipStoreNameSchema,
  OwnershipStoreUrlSchema,
  queryStringArray,
  ratingBound,
  RECENT_USED_LIMIT_DEFAULT,
  RECENT_USED_LIMIT_MAX,
  TRACKING_NUMBER_MAX,
  TrackingNumberSchema,
} from "./internal.js";
import {
  BookListViewSchema,
  LIST_INPUT_LIMITS,
  ListFacetEntrySchema,
  ListGenreFacetSchema,
  NewListInputSchema,
} from "./lists.js";
import { LoanInfoViewSchema, LoanNoteSchema } from "./loans.js";
import { MediaViewSchema } from "./media.js";
import { validateOrderInvariant } from "./order-financials.js";
import { LOAN_REMINDER_LEAD_DAYS } from "./profile.js";
import { BookPublisherRefSchema } from "./publishers.js";
import { NewSeriesInputSchema, SeriesViewSchema } from "./series.js";
import { BookTagsInputSchema, BookTagsReplacementSchema, TagViewSchema } from "./tags.js";
import { TaxonomyNameSchema } from "./taxonomy.js";
import { TRASH_PAGE_SIZE_DEFAULT, TrashDeletionResultSchema } from "./trash.js";

const BOOK_TITLE_MIN = 1;
export const BOOK_TITLE_MAX = 150;

export const BOOK_DESCRIPTION_MAX = 5000;

const BOOK_LIST_IDS_MAX = 50;
const BOOK_NEW_LISTS_MAX = LIST_INPUT_LIMITS.newListsMax;

const BOOK_PAGES_COUNT_MIN = 1;
const BOOK_PAGES_COUNT_MAX = 10000;
const BOOK_PUBLICATION_YEAR_MIN = 1000;
const BOOK_ORIGINAL_TITLE_MAX = 200;
const BOOK_CONTRIBUTOR_NAME_MAX = 100;
export const BOOK_DEDICATION_MAX = 2000;

const READING_CURRENT_PAGE_MIN = 0;
const READING_CURRENT_PAGE_MAX = 100000;
const READING_RATING_MIN = 0.5;
const READING_RATING_MAX = 10;
const READING_RATING_STEP = 0.5;
const READING_NOTE_MAX = 300;
const READING_IMPRESSION_MAX = 5000;

const ISBN_DIGITS_PATTERN = /^\d+$/;
const ISBN_10_LENGTH = 10;
const ISBN_13_LENGTH = 13;
const ISBN_10_CHECK_MODULUS = 11;
const ISBN_13_CHECK_MODULUS = 10;
const ISBN_13_ODD_WEIGHT = 1;
const ISBN_13_EVEN_WEIGHT = 3;

export const BookTitleSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.min(BOOK_TITLE_MIN, "Enter the book title").max(
      BOOK_TITLE_MAX,
      "Title must be at most 150 characters long",
    ),
  );

export const BookDescriptionSchema = z
  .string()
  .transform(collapseHorizontalSpaces)
  .pipe(NoHtmlString.max(BOOK_DESCRIPTION_MAX, "Description must be at most 5000 characters long"));

const isValidIsbn10 = (digits: string): boolean => {
  let sum = 0;
  for (let position = 0; position < ISBN_10_LENGTH; position += 1) {
    sum += Number(digits[position]) * (ISBN_10_LENGTH - position);
  }
  return sum % ISBN_10_CHECK_MODULUS === 0;
};

const isValidIsbn13 = (digits: string): boolean => {
  let sum = 0;
  for (let position = 0; position < ISBN_13_LENGTH; position += 1) {
    const weight = position % 2 === 0 ? ISBN_13_ODD_WEIGHT : ISBN_13_EVEN_WEIGHT;
    sum += Number(digits[position]) * weight;
  }
  return sum % ISBN_13_CHECK_MODULUS === 0;
};

export const isValidIsbn = (value: string): boolean => {
  if (!ISBN_DIGITS_PATTERN.test(value)) {
    return false;
  }
  if (value.length === ISBN_10_LENGTH) {
    return isValidIsbn10(value);
  }
  if (value.length === ISBN_13_LENGTH) {
    return isValidIsbn13(value);
  }
  return false;
};

export const BookPagesCountSchema = z
  .number()
  .int()
  .min(BOOK_PAGES_COUNT_MIN, "Pages must be greater than 0")
  .max(BOOK_PAGES_COUNT_MAX, "Pages must be at most 10000");

export const BookPublicationYearSchema = z
  .number()
  .int()
  .min(BOOK_PUBLICATION_YEAR_MIN, "Enter a valid publication year")
  .max(new Date().getUTCFullYear() + 1, "Enter a valid publication year");

export const IsbnSchema = z
  .string()
  .trim()
  .refine((value) => ISBN_DIGITS_PATTERN.test(value), "ISBN must contain digits only")
  .refine(isValidIsbn, "Enter a valid ISBN-10 or ISBN-13");

export const OriginalTitleSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.max(BOOK_ORIGINAL_TITLE_MAX, "Original title must be at most 200 characters long"),
  );

export const TranslatorSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.max(BOOK_CONTRIBUTOR_NAME_MAX, "Translator must be at most 100 characters long"),
  );

export const IllustratorSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.max(BOOK_CONTRIBUTOR_NAME_MAX, "Illustrator must be at most 100 characters long"),
  );

export const DedicationSchema = z
  .string()
  .transform(collapseHorizontalSpaces)
  .pipe(NoHtmlString.max(BOOK_DEDICATION_MAX, "Dedication must be at most 2000 characters long"));

export const ReadingNoteSchema = z
  .string()
  .transform(collapseHorizontalSpaces)
  .pipe(NoHtmlString.max(READING_NOTE_MAX, "Note must be at most 300 characters long"));

export const ReadingImpressionSchema = z
  .string()
  .transform(collapseHorizontalSpaces)
  .pipe(
    NoHtmlString.max(READING_IMPRESSION_MAX, "Impression must be at most 5000 characters long"),
  );

const ReadingCurrentPageSchema = z
  .number()
  .int()
  .min(READING_CURRENT_PAGE_MIN)
  .max(READING_CURRENT_PAGE_MAX);

const ReadingRatingSchema = z
  .number()
  .min(READING_RATING_MIN, "Rating must be from 0.5 to 10 in steps of 0.5")
  .max(READING_RATING_MAX, "Rating must be from 0.5 to 10 in steps of 0.5")
  .multipleOf(READING_RATING_STEP, "Rating must be from 0.5 to 10 in steps of 0.5");

export const ReadingProgressInputSchema = z
  .object({
    abandonedAt: notInFutureDate("Abandoned date must not be in the future").nullable().optional(),
    currentPage: ReadingCurrentPageSchema.nullable().optional(),
    finishedAt: notInFutureDate("Finished date must not be in the future").nullable().optional(),
    impression: ReadingImpressionSchema.nullable().optional(),
    note: ReadingNoteSchema.nullable().optional(),
    pausedAt: notInFutureDate("Paused date must not be in the future").nullable().optional(),
    rating: ReadingRatingSchema.nullable().optional(),
    startedAt: notInFutureDate("Start date must not be in the future").nullable().optional(),
  })
  .optional();

export const ReadingLossFieldSchema = z.enum(["rating", "impression"]);

export type ReadingLossField = z.infer<typeof ReadingLossFieldSchema>;

export const READING_STATUS_ERROR_CODES = {
  UNCONFIRMED_LOSS: "READING_STATUS_UNCONFIRMED_LOSS",
} as const;

export type ReadingStatusErrorCode = ValueOf<typeof READING_STATUS_ERROR_CODES>;

export const ChangeReadingStatusInputSchema = z.object({
  confirmedLosses: z.array(ReadingLossFieldSchema).optional(),
  currentPage: ReadingCurrentPageSchema.optional(),
  date: notInFutureDate("Date must not be in the future").optional(),
  impression: ReadingImpressionSchema.nullable().optional(),
  note: ReadingNoteSchema.nullable().optional(),
  rating: ReadingRatingSchema.nullable().optional(),
  resetProgress: z.boolean().optional(),
  status: ReadingStatusSchema,
});

export const UpdateReadingProgressInputSchema = z.object({
  currentPage: ReadingCurrentPageSchema,
  markAsFinished: z.boolean().optional(),
  updateDate: notInFutureDate("Update date must not be in the future").optional(),
});

const OWNERSHIP_PERSON_NAME_MIN = 1;
export const OWNERSHIP_PERSON_NAME_MAX = 100;

export {
  OWNERSHIP_STORE_NAME_MAX,
  OwnershipPriceSchema,
  OwnershipStoreNameSchema,
  OwnershipStoreUrlSchema,
} from "./internal.js";

const OwnershipPersonNameSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.min(OWNERSHIP_PERSON_NAME_MIN, "Enter the person's name").max(
      OWNERSHIP_PERSON_NAME_MAX,
      "Name must be at most 100 characters long",
    ),
  );

export const PURCHASE_INPUT_LIMITS = {
  priceMax: OWNERSHIP_PRICE_MAX,
  priceMin: OWNERSHIP_PRICE_MIN,
  storeNameMax: OWNERSHIP_STORE_NAME_MAX,
} as const;

const PurchaseInfoFieldsSchema = z.object({
  currency: CurrencySchema.nullable().optional(),
  expectedPrice: OwnershipPriceSchema.nullable().optional(),
  note: OwnershipNoteSchema.nullable().optional(),
  storeName: OwnershipStoreNameSchema.nullable().optional(),
  storeUrl: OwnershipStoreUrlSchema.nullable().optional(),
});

export const PurchaseInfoInputSchema = PurchaseInfoFieldsSchema.optional();

export type PurchaseInfoInput = z.infer<typeof PurchaseInfoInputSchema>;

export const MarkBoughtInputSchema = z.object({
  currency: CurrencySchema.nullable().optional(),
  expectedPrice: OwnershipPriceSchema.nullable().optional(),
  purchasedAt: notInFutureDate("Purchase date must not be in the future").optional(),
  storeName: OwnershipStoreNameSchema.nullable().optional(),
});

export type MarkBoughtInput = z.infer<typeof MarkBoughtInputSchema>;

export const DeliveryInfoInputSchema = z
  .object({
    currency: CurrencySchema.optional(),
    deliveryService: DeliveryServiceSchema.nullable().optional(),
    deliveryStatus: ActiveShipmentStatusSchema.optional(),
    expectedDeliveryDate: z.iso.date().nullable().optional(),
    isFree: z.boolean().optional(),
    isShipped: z.boolean().optional(),
    note: OwnershipNoteSchema.nullable().optional(),
    orderDate: notInFutureDate("Order date must not be in the future").nullable().optional(),
    orderNumber: OwnershipOrderNumberSchema.nullable().optional(),
    price: OwnershipPriceSchema.nullable().optional(),
    storeName: OwnershipStoreNameSchema.nullable().optional(),
    trackingNumber: TrackingNumberSchema.nullable().optional(),
    trackingUrl: OwnershipStoreUrlSchema.nullable().optional(),
  })
  .refine(isExpectedNotBeforeOrder, {
    error: EXPECTED_DELIVERY_BEFORE_ORDER_MESSAGE,
    path: ["expectedDeliveryDate"],
  })
  .optional();

export type DeliveryInfoInput = z.infer<typeof DeliveryInfoInputSchema>;

export const DELIVERY_INPUT_LIMITS = {
  noteMax: OWNERSHIP_NOTE_MAX,
  orderNumberMax: OWNERSHIP_ORDER_NUMBER_MAX,
  priceMax: OWNERSHIP_PRICE_MAX,
  priceMin: OWNERSHIP_PRICE_MIN,
  serviceMax: DELIVERY_SERVICE_LIMITS.nameMax,
  serviceMin: DELIVERY_SERVICE_LIMITS.nameMin,
  storeNameMax: OWNERSHIP_STORE_NAME_MAX,
  trackingNumberMax: TRACKING_NUMBER_MAX,
  trackingUrlMax: OWNERSHIP_STORE_URL_MAX,
} as const;

export const CreateDeliveryInputSchema = z
  .object({
    currency: CurrencySchema,
    deliveryService: DeliveryServiceSchema.optional(),
    expectedDeliveryDate: z.iso.date().optional(),
    isFree: z.boolean().default(false),
    note: OwnershipNoteSchema.optional(),
    orderDate: notInFutureDate("Order date must not be in the future"),
    orderNumber: OwnershipOrderNumberSchema.optional(),
    price: OwnershipPriceSchema.optional(),
    storeName: OwnershipStoreNameSchema,
    trackingNumber: TrackingNumberSchema.optional(),
    trackingUrl: OwnershipStoreUrlSchema.optional(),
  })
  .refine(isExpectedNotBeforeOrder, {
    error: EXPECTED_DELIVERY_BEFORE_ORDER_MESSAGE,
    path: ["expectedDeliveryDate"],
  })
  .superRefine((delivery, context) => {
    const validation = validateOrderInvariant({
      currency: delivery.currency,
      isFree: delivery.isFree,
      itemPrices: [delivery.price ?? null],
    });
    if (validation.error !== null) {
      context.addIssue({ code: "custom", message: validation.error, path: ["price"] });
    }
  });

export type CreateDeliveryInput = z.infer<typeof CreateDeliveryInputSchema>;

export const UpdateDeliveryInputSchema = z
  .object({
    currency: CurrencySchema.optional(),
    deliveryService: DeliveryServiceSchema.nullable().optional(),
    expectedDeliveryDate: z.iso.date().nullable().optional(),
    isFree: z.boolean().optional(),
    note: OwnershipNoteSchema.nullable().optional(),
    orderDate: notInFutureDate("Order date must not be in the future").nullable().optional(),
    orderNumber: OwnershipOrderNumberSchema.nullable().optional(),
    price: OwnershipPriceSchema.nullable().optional(),
    status: ActiveShipmentStatusSchema.optional(),
    storeName: OwnershipStoreNameSchema.nullable().optional(),
    trackingNumber: TrackingNumberSchema.nullable().optional(),
    trackingUrl: OwnershipStoreUrlSchema.nullable().optional(),
  })
  .refine(isExpectedNotBeforeOrder, {
    error: EXPECTED_DELIVERY_BEFORE_ORDER_MESSAGE,
    path: ["expectedDeliveryDate"],
  });

export type UpdateDeliveryInput = z.infer<typeof UpdateDeliveryInputSchema>;

export const CancelDeliveryInputSchema = z.object({
  cancelReason: CancelReasonSchema.nullable().optional(),
  keepAsWantToBuy: z.boolean().default(true),
});

export type CancelDeliveryInput = z.infer<typeof CancelDeliveryInputSchema>;

export const ReceiveDeliveryInputSchema = z.object({
  receivedAt: notInFutureDate("Received date must not be in the future").optional(),
});

export type ReceiveDeliveryInput = z.infer<typeof ReceiveDeliveryInputSchema>;

export const LOAN_SCHEDULE_MESSAGES = {
  reminderNeedsReturnDate: "Select a return date for the reminder",
  returnBeforeLoan: "Expected return cannot be before the loan date",
} as const;

export const LOAN_QUICK_ACTIONS = {
  extendDays: [7, 14],
  reminderBeforeDays: [1, 3, 7],
} as const;

export const ExtendLoanInputSchema = z.object({
  days: z.literal([...LOAN_QUICK_ACTIONS.extendDays]),
});

export type ExtendLoanInput = z.infer<typeof ExtendLoanInputSchema>;

export const SetLoanReminderInputSchema = z.object({
  remindBeforeDays: z
    .number()
    .int()
    .min(LOAN_REMINDER_LEAD_DAYS.min)
    .max(LOAN_REMINDER_LEAD_DAYS.max)
    .nullable(),
});

export type SetLoanReminderInput = z.infer<typeof SetLoanReminderInputSchema>;

const isReturnNotBeforeLoan = (value: {
  expectedReturnDate?: Nullable<string>;
  loanDate?: Nullable<string>;
}): boolean =>
  value.loanDate === undefined ||
  value.loanDate === null ||
  value.expectedReturnDate === undefined ||
  value.expectedReturnDate === null ||
  value.expectedReturnDate >= value.loanDate;

export const LOAN_PERSON_REQUIRED_MESSAGE = "Enter the person's name";

export function hasLoanPersonIdentity(value: {
  loanContactId?: string;
  personName?: string;
}): boolean {
  return value.loanContactId !== undefined || (value.personName ?? "").length > 0;
}

const LoanInfoFieldsSchema = z.object({
  expectedReturnDate: z.iso.date().nullable().optional(),
  loanContactId: z.uuid().optional(),
  loanDate: notInFutureDate("Loan date must not be in the future").nullable().optional(),
  note: LoanNoteSchema.nullable().optional(),
  personName: OwnershipPersonNameSchema.optional(),
});

export const LoanInfoInputSchema = LoanInfoFieldsSchema.refine(isReturnNotBeforeLoan, {
  error: LOAN_SCHEDULE_MESSAGES.returnBeforeLoan,
  path: ["expectedReturnDate"],
}).optional();

export type LoanInfoInput = z.infer<typeof LoanInfoInputSchema>;

export const CreateLoanInputSchema = z
  .object({
    direction: LoanDirectionSchema,
    expectedReturnDate: z.iso.date().nullable().optional(),
    loanContactId: z.uuid().optional(),
    loanDate: notInFutureDate("Loan date must not be in the future"),
    note: LoanNoteSchema.nullable().optional(),
    personName: OwnershipPersonNameSchema.optional(),
    remindToReturn: z.boolean().optional(),
  })
  .refine(isReturnNotBeforeLoan, {
    error: LOAN_SCHEDULE_MESSAGES.returnBeforeLoan,
    path: ["expectedReturnDate"],
  })
  .refine(hasLoanPersonIdentity, {
    error: LOAN_PERSON_REQUIRED_MESSAGE,
    path: ["personName"],
  })
  .refine(
    (value) =>
      value.remindToReturn !== true ||
      (value.expectedReturnDate !== undefined && value.expectedReturnDate !== null),
    {
      error: LOAN_SCHEDULE_MESSAGES.reminderNeedsReturnDate,
      path: ["expectedReturnDate"],
    },
  );

export type CreateLoanInput = z.infer<typeof CreateLoanInputSchema>;

const EMPTY_LOAN_UPDATE_MESSAGE = "Provide at least one loan field to update";

export const UpdateLoanInputSchema = z
  .object({
    expectedReturnDate: z.iso.date().nullable().optional(),
    loanContactId: z.uuid().optional(),
    loanDate: notInFutureDate("Loan date must not be in the future").nullable().optional(),
    note: LoanNoteSchema.nullable().optional(),
    personName: OwnershipPersonNameSchema.optional(),
    remindToReturn: z.boolean().optional(),
  })
  .refine((input) => Object.values(input).some((fieldValue) => fieldValue !== undefined), {
    error: EMPTY_LOAN_UPDATE_MESSAGE,
    path: ["personName"],
  })
  .refine(isReturnNotBeforeLoan, {
    error: LOAN_SCHEDULE_MESSAGES.returnBeforeLoan,
    path: ["expectedReturnDate"],
  })
  .refine((value) => value.remindToReturn !== true || value.expectedReturnDate !== null, {
    error: LOAN_SCHEDULE_MESSAGES.reminderNeedsReturnDate,
    path: ["expectedReturnDate"],
  });

export type UpdateLoanInput = z.infer<typeof UpdateLoanInputSchema>;

export const LOAN_BATCH_MAX = LIST_PAGE_SIZE_MAX;

export const CreateLoansBatchInputSchema = z
  .object({
    bookIds: z.array(z.uuid()).min(1).max(LOAN_BATCH_MAX),
    direction: LoanDirectionSchema,
    expectedReturnDate: z.iso.date().nullable().optional(),
    loanContactId: z.uuid(),
    loanDate: notInFutureDate("Loan date must not be in the future"),
    note: LoanNoteSchema.nullable().optional(),
    remindToReturn: z.boolean().optional(),
  })
  .refine(isReturnNotBeforeLoan, {
    error: LOAN_SCHEDULE_MESSAGES.returnBeforeLoan,
    path: ["expectedReturnDate"],
  })
  .refine(
    (value) =>
      value.remindToReturn !== true ||
      (value.expectedReturnDate !== undefined && value.expectedReturnDate !== null),
    {
      error: LOAN_SCHEDULE_MESSAGES.reminderNeedsReturnDate,
      path: ["expectedReturnDate"],
    },
  );

export type CreateLoansBatchInput = z.infer<typeof CreateLoansBatchInputSchema>;

export const CreateLoansBatchResultSchema = z.object({
  createdBookIds: z.array(z.uuid()),
});

export type CreateLoansBatchResult = z.infer<typeof CreateLoansBatchResultSchema>;

export const LOAN_BATCH_CONFLICT_CODE = "BATCH_LOAN_CONFLICT";

export const LoanBatchConflictReasonSchema = z.enum([
  "active_loan_exists",
  "book_not_found",
  "borrow_requires_available_ownership",
  "lend_requires_owned",
]);

export type LoanBatchConflictReason = z.infer<typeof LoanBatchConflictReasonSchema>;

export const LoanBatchConflictDetailsSchema = z.object({
  conflicts: z.array(z.object({ bookId: z.uuid(), reason: LoanBatchConflictReasonSchema })).min(1),
});

export type LoanBatchConflictDetails = z.infer<typeof LoanBatchConflictDetailsSchema>;

export const LOAN_ERROR_CODES = {
  activeLoanExists: "LOAN_ACTIVE_EXISTS",
  bookNotFound: "LOAN_BOOK_NOT_FOUND",
  borrowRequiresFreeBook: "LOAN_BORROW_REQUIRES_FREE_BOOK",
  extendRequiresReturnDate: "LOAN_EXTEND_REQUIRES_RETURN_DATE",
  lendRequiresOwned: "LOAN_LEND_REQUIRES_OWNED",
  loanNotFound: "LOAN_NOT_FOUND",
  reminderRequiresReturnDate: "LOAN_REMINDER_REQUIRES_RETURN_DATE",
  returnRequiresLoan: "LOAN_RETURN_REQUIRES_LOAN",
} as const;

export type LoanErrorCode = ValueOf<typeof LOAN_ERROR_CODES>;

export const BOOK_SERIES_ERROR_CODES = {
  authorsConflict: "BOOK_SERIES_AUTHORS_CONFLICT",
  partNumberExceedsTotal: "BOOK_PART_NUMBER_EXCEEDS_TOTAL",
} as const;

export const BOOK_SERIES_AUTHORS_CONFLICT_MESSAGE =
  "Book authors must match the authors of the series";

export const BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE =
  "Part number can't be greater than the total books in the series";

export const BOOK_SERIES_PART_NUMBER_TAKEN_CODE = "book_series_part_number_taken";

export const BOOK_SERIES_REQUIRED_MESSAGE = "Choose an existing series or create a new one";

export const CreateBookInputSchema = z
  .object({
    addToReadingQueue: z.boolean().default(false),
    ageCategory: AgeCategorySchema.default("not_specified"),
    authors: BookAuthorsInputSchema,
    bookType: BookTypeSchema.default("solo"),
    coverMediaId: z.uuid().nullable().optional(),
    dedication: DedicationSchema.nullable().optional(),
    deliveryInfo: DeliveryInfoInputSchema,
    description: BookDescriptionSchema.nullable().optional(),
    formats: BookFormatsSchema.default([]),
    genres: BookGenresSchema.default([]),
    illustrator: IllustratorSchema.nullable().optional(),
    isbn: IsbnSchema.nullable().optional(),
    isFavorite: z.boolean().default(false),
    language: BookLanguageSchema.default("ukrainian"),
    listIds: z.array(z.uuid()).max(BOOK_LIST_IDS_MAX).optional(),
    loanInfo: LoanInfoInputSchema,
    newLists: z.array(NewListInputSchema).max(BOOK_NEW_LISTS_MAX).optional(),
    newSeries: NewSeriesInputSchema.optional(),
    originalTitle: OriginalTitleSchema.nullable().optional(),
    ownershipStatus: OwnershipStatusSchema.default("none"),
    pagesCount: BookPagesCountSchema.nullable().optional(),
    partNumber: BookPartNumberSchema.optional(),
    publicationYear: BookPublicationYearSchema.nullable().optional(),
    publisherId: z.uuid().optional(),
    publisherName: TaxonomyNameSchema.optional(),
    purchaseInfo: PurchaseInfoInputSchema,
    queuePriority: QueuePrioritySchema.optional(),
    queuePriorityReason: QueuePriorityReasonSchema.nullable().optional(),
    queuePriorityReasonCustomText: z
      .string()
      .max(QUEUE_PRIORITY_REASON_CUSTOM_TEXT_MAX)
      .nullable()
      .optional(),
    queuePriorityTargetDate: z.iso.date().nullable().optional(),
    readingProgress: ReadingProgressInputSchema,
    readingStatus: ReadingStatusSchema.default("not_started"),
    seriesId: z.uuid().optional(),
    tags: BookTagsInputSchema.default([]),
    title: BookTitleSchema,
    translator: TranslatorSchema.nullable().optional(),
  })
  .refine((value) => !(value.publisherId !== undefined && value.publisherName !== undefined), {
    error: "Provide either an existing publisher or a custom publisher name",
    path: ["publisherName"],
  })
  .superRefine((value, context) => {
    const currentPage = value.readingProgress?.currentPage;
    const pagesCount = value.pagesCount;
    if (
      currentPage !== undefined &&
      currentPage !== null &&
      pagesCount !== undefined &&
      pagesCount !== null &&
      currentPage > pagesCount
    ) {
      context.addIssue({
        code: "custom",
        message: "Current page cannot exceed the page count",
        path: ["readingProgress", "currentPage"],
      });
    }

    if (
      ownershipStatusUsesLoan(value.ownershipStatus) &&
      !hasLoanPersonIdentity(value.loanInfo ?? {})
    ) {
      context.addIssue({
        code: "custom",
        message: LOAN_PERSON_REQUIRED_MESSAGE,
        path: ["loanInfo", "personName"],
      });
    }

    if (value.bookType === "series_part") {
      const hasExistingSeries = value.seriesId !== undefined;
      const hasNewSeries = value.newSeries !== undefined;
      if (hasExistingSeries === hasNewSeries) {
        context.addIssue({
          code: "custom",
          message: BOOK_SERIES_REQUIRED_MESSAGE,
          path: ["newSeries"],
        });
      }

      if (value.partNumber === undefined) {
        context.addIssue({
          code: "custom",
          message: "Enter the part number",
          path: ["partNumber"],
        });
      }

      const totalBooks = value.newSeries?.totalBooks;
      if (
        totalBooks !== undefined &&
        value.partNumber !== undefined &&
        totalBooks < value.partNumber
      ) {
        context.addIssue({
          code: "custom",
          message: BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE,
          path: ["partNumber"],
        });
      }
    }
  });

export const EDIT_BOOK_GUARD_KEYS = [
  "title",
  "originalTitle",
  "description",
  "cover",
  "illustrator",
  "translator",
  "isbn",
  "ageCategory",
  "language",
  "publicationYear",
  "formats",
  "genres",
  "authors",
  "publisher",
  "lists",
  "tags",
  "dedication",
  "favorite",
  "reading",
  "seriesPlacement",
  "ownership",
  "queue",
] as const;

export const EditBookGuardKeySchema = z.enum(EDIT_BOOK_GUARD_KEYS);

export type EditBookGuardKey = z.infer<typeof EditBookGuardKeySchema>;

const EDIT_BOOK_GUARD_TOKEN_MAX = 64;

const EditBookGuardTokenSchema = z.string().min(1).max(EDIT_BOOK_GUARD_TOKEN_MAX);

export const EditBookGuardSchema = z.record(EditBookGuardKeySchema, EditBookGuardTokenSchema);

export type EditBookGuard = z.infer<typeof EditBookGuardSchema>;

export const ExpectedBookEditSchema = z.partialRecord(
  EditBookGuardKeySchema,
  EditBookGuardTokenSchema,
);

export type ExpectedBookEdit = z.infer<typeof ExpectedBookEditSchema>;

export const BOOK_EDIT_ERROR_CODES = {
  conflict: "book_edit_conflict",
  guardRequired: "book_edit_guard_required",
} as const;

export type BookEditErrorCode = ValueOf<typeof BOOK_EDIT_ERROR_CODES>;

export const BookEditConflictDetailsSchema = z.object({
  conflictKeys: z.array(EditBookGuardKeySchema).min(1),
});

export type BookEditConflictDetails = z.infer<typeof BookEditConflictDetailsSchema>;

export const UpdateBookInputSchema = z
  .object({
    addToReadingQueue: z.boolean().optional(),
    ageCategory: AgeCategorySchema.optional(),
    authors: BookAuthorsInputSchema.optional(),
    bookType: BookTypeSchema.optional(),
    confirmedLosses: z.array(ReadingLossFieldSchema).optional(),
    coverMediaId: z.uuid().nullable().optional(),
    dedication: DedicationSchema.nullable().optional(),
    deliveryInfo: DeliveryInfoInputSchema,
    description: BookDescriptionSchema.nullable().optional(),
    expectedEdit: ExpectedBookEditSchema.optional(),
    formats: BookFormatsSchema.optional(),
    genres: BookGenresSchema.optional(),
    illustrator: IllustratorSchema.nullable().optional(),
    isbn: IsbnSchema.nullable().optional(),
    isFavorite: z.boolean().optional(),
    isFavoriteDedication: z.boolean().optional(),
    language: BookLanguageSchema.optional(),
    listIds: z.array(z.uuid()).max(BOOK_LIST_IDS_MAX).optional(),
    loanInfo: LoanInfoInputSchema,
    newLists: z.array(NewListInputSchema).max(BOOK_NEW_LISTS_MAX).optional(),
    newSeries: NewSeriesInputSchema.optional(),
    originalTitle: OriginalTitleSchema.nullable().optional(),
    ownershipStatus: OwnershipStatusSchema.optional(),
    pagesCount: BookPagesCountSchema.nullable().optional(),
    partNumber: BookPartNumberSchema.optional(),
    publicationYear: BookPublicationYearSchema.nullable().optional(),
    publisherId: z.uuid().nullable().optional(),
    publisherName: TaxonomyNameSchema.optional(),
    purchaseInfo: PurchaseInfoInputSchema,
    queuePriority: QueuePrioritySchema.optional(),
    queuePriorityReason: QueuePriorityReasonSchema.nullable().optional(),
    queuePriorityReasonCustomText: z
      .string()
      .max(QUEUE_PRIORITY_REASON_CUSTOM_TEXT_MAX)
      .nullable()
      .optional(),
    queuePriorityTargetDate: z.iso.date().nullable().optional(),
    readingProgress: ReadingProgressInputSchema,
    readingStatus: ReadingStatusSchema.optional(),
    seriesId: z.uuid().optional(),
    tags: BookTagsReplacementSchema.optional(),
    title: BookTitleSchema.optional(),
    translator: TranslatorSchema.nullable().optional(),
  })
  .refine((value) => !(value.publisherId !== undefined && value.publisherName !== undefined), {
    error: "Provide either an existing publisher or a custom publisher name",
    path: ["publisherName"],
  })
  .superRefine((value, context) => {
    const currentPage = value.readingProgress?.currentPage;
    const pagesCount = value.pagesCount;
    if (
      currentPage !== undefined &&
      currentPage !== null &&
      pagesCount !== undefined &&
      pagesCount !== null &&
      currentPage > pagesCount
    ) {
      context.addIssue({
        code: "custom",
        message: "Current page cannot exceed the page count",
        path: ["readingProgress", "currentPage"],
      });
    }

    if (value.bookType === "series_part") {
      const hasExistingSeries = value.seriesId !== undefined;
      const hasNewSeries = value.newSeries !== undefined;
      if (hasExistingSeries === hasNewSeries) {
        context.addIssue({
          code: "custom",
          message: BOOK_SERIES_REQUIRED_MESSAGE,
          path: ["newSeries"],
        });
      }

      if (value.partNumber === undefined) {
        context.addIssue({
          code: "custom",
          message: "Enter the part number",
          path: ["partNumber"],
        });
      }

      const totalBooks = value.newSeries?.totalBooks;
      if (
        totalBooks !== undefined &&
        value.partNumber !== undefined &&
        totalBooks < value.partNumber
      ) {
        context.addIssue({
          code: "custom",
          message: BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE,
          path: ["partNumber"],
        });
      }
    }
  });

export type UpdateBookInput = z.infer<typeof UpdateBookInputSchema>;

const EDIT_BOOK_GUARD_KEY_BY_FIELD = {
  addToReadingQueue: "queue",
  ageCategory: "ageCategory",
  authors: "authors",
  bookType: "seriesPlacement",
  confirmedLosses: null,
  coverMediaId: "cover",
  dedication: "dedication",
  deliveryInfo: "ownership",
  description: "description",
  expectedEdit: null,
  formats: "formats",
  genres: "genres",
  illustrator: "illustrator",
  isbn: "isbn",
  isFavorite: "favorite",
  isFavoriteDedication: "dedication",
  language: "language",
  listIds: "lists",
  loanInfo: "ownership",
  newLists: "lists",
  newSeries: "seriesPlacement",
  originalTitle: "originalTitle",
  ownershipStatus: "ownership",
  pagesCount: "reading",
  partNumber: "seriesPlacement",
  publicationYear: "publicationYear",
  publisherId: "publisher",
  publisherName: "publisher",
  purchaseInfo: "ownership",
  queuePriority: "queue",
  queuePriorityReason: "queue",
  queuePriorityReasonCustomText: "queue",
  queuePriorityTargetDate: "queue",
  readingProgress: "reading",
  readingStatus: "reading",
  seriesId: "seriesPlacement",
  tags: "tags",
  title: "title",
  translator: "translator",
} as const satisfies Record<keyof UpdateBookInput, Nullable<EditBookGuardKey>>;

const GUARD_KEY_BY_FIELD_NAME = new Map<string, Nullable<EditBookGuardKey>>(
  Object.entries(EDIT_BOOK_GUARD_KEY_BY_FIELD),
);

const GUARD_FREE_EDIT_FIELDS: ReadonlySet<string> = new Set<keyof UpdateBookInput>([
  "isFavorite",
  "isFavoriteDedication",
]);

export function isGuardFreeBookEdit(input: UpdateBookInput): boolean {
  const [field, ...otherFields] = listDefinedFields(input);
  return field !== undefined && otherFields.length === 0 && GUARD_FREE_EDIT_FIELDS.has(field);
}

export function resolveEditGuardKeys(input: UpdateBookInput): EditBookGuardKey[] {
  const touchedKeys = new Set(
    listDefinedFields(input).map((field) => GUARD_KEY_BY_FIELD_NAME.get(field) ?? null),
  );
  return EDIT_BOOK_GUARD_KEYS.filter((guardKey) => touchedKeys.has(guardKey));
}

function listDefinedFields(input: UpdateBookInput): string[] {
  return Object.entries(input).flatMap(([field, value]) => (value === undefined ? [] : [field]));
}

export const BOOK_BULK_LIMITS = {
  bookIdsMax: LIST_PAGE_SIZE_MAX,
} as const;

export const BulkBookIdsSchema = z.object({
  bookIds: z.array(z.uuid()).min(1).max(BOOK_BULK_LIMITS.bookIdsMax),
});

export type BulkBookIds = z.infer<typeof BulkBookIdsSchema>;

const bulkSourceListFields = {
  sourceListId: z
    .uuid()
    .describe("Restricts the write to books that are still in this list")
    .optional(),
};

export const BulkFavoriteInputSchema = BulkBookIdsSchema.extend({
  ...bulkSourceListFields,
  isFavorite: z.boolean(),
});

export type BulkFavoriteInput = z.infer<typeof BulkFavoriteInputSchema>;

export const BulkReadingQueueInputSchema = BulkBookIdsSchema.extend(bulkSourceListFields);

export type BulkReadingQueueInput = z.infer<typeof BulkReadingQueueInputSchema>;

export const BulkReadingStatusInputSchema = BulkBookIdsSchema.extend({
  readingStatus: ReadingStatusSchema,
});

export type BulkReadingStatusInput = z.infer<typeof BulkReadingStatusInputSchema>;

const bulkExpectedOwnershipFields = {
  expectedSource: z
    .literal("none")
    .describe("Skips books whose ownership status has already been set")
    .optional(),
};

export const BulkOwnershipStatusInputSchema = BulkBookIdsSchema.extend({
  ...bulkExpectedOwnershipFields,
  ownershipStatus: OwnershipStatusSchema,
});

export type BulkOwnershipStatusInput = z.infer<typeof BulkOwnershipStatusInputSchema>;

export const BulkTagsInputSchema = BulkBookIdsSchema.extend({
  tags: BookTagsInputSchema,
});

export type BulkTagsInput = z.infer<typeof BulkTagsInputSchema>;

export const BulkListsInputSchema = BulkBookIdsSchema.extend({
  ...bulkSourceListFields,
  listIds: z.array(z.uuid()).max(BOOK_LIST_IDS_MAX).optional(),
  newLists: z.array(NewListInputSchema).max(BOOK_NEW_LISTS_MAX).optional(),
});

export type BulkListsInput = z.infer<typeof BulkListsInputSchema>;

export const BulkActionOutcomeSchema = z.enum(["succeeded", "skipped", "failed", "unknown"]);

export type BulkActionOutcome = z.infer<typeof BulkActionOutcomeSchema>;

export const BulkActionReasonCodeSchema = z.enum(["already_set", "not_eligible", "unavailable"]);

export type BulkActionReasonCode = z.infer<typeof BulkActionReasonCodeSchema>;

export const BulkActionDetailCodeSchema = z.enum([
  "active_loan",
  "active_order",
  "ambiguous_cycle",
  "cycle_not_started",
  "not_queueable",
  "protected_loss",
  "purchase_info_at_risk",
  "source_changed",
  "source_not_allowed",
  "tag_limit",
]);

export type BulkActionDetailCode = z.infer<typeof BulkActionDetailCodeSchema>;

export const BulkActionItemResultSchema = z.object({
  bookId: z.uuid(),
  detailCode: BulkActionDetailCodeSchema.optional(),
  outcome: BulkActionOutcomeSchema,
  reasonCode: BulkActionReasonCodeSchema.optional(),
});

export type BulkActionItemResult = z.infer<typeof BulkActionItemResultSchema>;

export const BulkActionResultSchema = z.object({
  affected: z.number().int().nonnegative(),
  items: z.array(BulkActionItemResultSchema).optional(),
});

export type BulkActionResult = z.infer<typeof BulkActionResultSchema>;

const UniqueBulkBookIdsSchema = BulkBookIdsSchema.shape.bookIds.refine(
  (bookIds) => new Set(bookIds).size === bookIds.length,
  "A book can be listed only once",
);

export const BulkStatusPreviewInputSchema = z.discriminatedUnion("kind", [
  z.object({
    bookIds: UniqueBulkBookIdsSchema,
    kind: z.literal("reading"),
    target: ReadingStatusSchema,
  }),
  z.object({
    ...bulkExpectedOwnershipFields,
    bookIds: UniqueBulkBookIdsSchema,
    kind: z.literal("ownership"),
    target: BulkOwnershipTargetSchema,
  }),
]);

export type BulkStatusPreviewInput = z.infer<typeof BulkStatusPreviewInputSchema>;

export const BulkStatusImpactSchema = z.enum(["cycle", "goals", "progress", "queue"]);

export type BulkStatusImpact = z.infer<typeof BulkStatusImpactSchema>;

export const BulkStatusPreviewItemSchema = z.discriminatedUnion("status", [
  z.object({
    bookId: z.uuid(),
    impacts: z.array(BulkStatusImpactSchema),
    status: z.literal("ready"),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("already") }),
  z.object({
    bookId: z.uuid(),
    detailCode: BulkActionDetailCodeSchema,
    status: z.literal("blocked"),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("unavailable") }),
]);

export type BulkStatusPreviewItem = z.infer<typeof BulkStatusPreviewItemSchema>;

export const BulkStatusPreviewSchema = z.object({
  items: z.array(BulkStatusPreviewItemSchema),
});

export type BulkStatusPreview = z.infer<typeof BulkStatusPreviewSchema>;

export const BOOK_RESTORE_LIMITS = {
  previewMax: BOOK_BULK_LIMITS.bookIdsMax,
  transportMax: 20,
} as const;

export const BookRestoreReceiptSchema = z.object({
  bookId: z.uuid(),
  expectedDeletedAt: z.iso.datetime(),
});

export type BookRestoreReceipt = z.infer<typeof BookRestoreReceiptSchema>;

function bookRestoreReceipts(max: number) {
  return z
    .array(BookRestoreReceiptSchema)
    .min(1)
    .max(max)
    .refine(
      (receipts) => new Set(receipts.map(({ bookId }) => bookId)).size === receipts.length,
      "A book can be listed only once",
    );
}

export const BulkRestorePreviewInputSchema = z.object({
  receipts: bookRestoreReceipts(BOOK_RESTORE_LIMITS.previewMax),
});

export type BulkRestorePreviewInput = z.infer<typeof BulkRestorePreviewInputSchema>;

export const BulkRestoreInputSchema = z.object({
  receipts: bookRestoreReceipts(BOOK_RESTORE_LIMITS.transportMax),
});

export type BulkRestoreInput = z.infer<typeof BulkRestoreInputSchema>;

export const BookRestoreBlockReasonSchema = z.enum(["part_number_taken"]);

export type BookRestoreBlockReason = z.infer<typeof BookRestoreBlockReasonSchema>;

export const BulkRestorePreviewItemSchema = z.discriminatedUnion("status", [
  z.object({ bookId: z.uuid(), status: z.literal("ready"), title: z.string() }),
  z.object({ bookId: z.uuid(), status: z.literal("already_active"), title: z.string() }),
  z.object({ bookId: z.uuid(), status: z.literal("stale_version"), title: z.string() }),
  z.object({
    bookId: z.uuid(),
    reason: BookRestoreBlockReasonSchema,
    status: z.literal("blocked"),
    title: z.string(),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("unavailable") }),
]);

export type BulkRestorePreviewItem = z.infer<typeof BulkRestorePreviewItemSchema>;

export const BulkRestorePreviewSchema = z.object({
  items: z.array(BulkRestorePreviewItemSchema),
});

export type BulkRestorePreview = z.infer<typeof BulkRestorePreviewSchema>;

export const BulkRestoreItemResultSchema = z.discriminatedUnion("status", [
  z.object({ bookId: z.uuid(), status: z.literal("restored") }),
  z.object({ bookId: z.uuid(), status: z.literal("already_active") }),
  z.object({ bookId: z.uuid(), status: z.literal("stale_version") }),
  z.object({
    bookId: z.uuid(),
    reason: BookRestoreBlockReasonSchema,
    status: z.literal("blocked"),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("unavailable") }),
  z.object({ bookId: z.uuid(), status: z.literal("failed") }),
  z.object({ bookId: z.uuid(), status: z.literal("unknown") }),
]);

export type BulkRestoreItemResult = z.infer<typeof BulkRestoreItemResultSchema>;

export const BulkRestoreResultSchema = z.object({
  affected: z.number().int().nonnegative(),
  items: z.array(BulkRestoreItemResultSchema),
});

export type BulkRestoreResult = z.infer<typeof BulkRestoreResultSchema>;

export const BookDeleteBlockReasonSchema = z.enum(["active_loan", "active_delivery"]);

export type BookDeleteBlockReason = z.infer<typeof BookDeleteBlockReasonSchema>;

const BookDeleteBlockReasonsSchema = z.array(BookDeleteBlockReasonSchema).min(1);

export const BOOK_DELETE_ERROR_CODES = {
  blocked: "book_delete_blocked",
} as const;

export type BookDeleteErrorCode = ValueOf<typeof BOOK_DELETE_ERROR_CODES>;

export const BookDeleteBlockedDetailsSchema = z.object({
  reasons: BookDeleteBlockReasonsSchema,
});

export type BookDeleteBlockedDetails = z.infer<typeof BookDeleteBlockedDetailsSchema>;

export const BookDeleteEligibilitySchema = z.discriminatedUnion("status", [
  z.object({ bookId: z.uuid(), status: z.literal("eligible") }),
  z.object({
    bookId: z.uuid(),
    reasons: BookDeleteBlockReasonsSchema,
    status: z.literal("blocked"),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("unavailable") }),
]);

export type BookDeleteEligibility = z.infer<typeof BookDeleteEligibilitySchema>;

export const BookDeletePreviewSchema = z.object({
  items: z.array(BookDeleteEligibilitySchema),
});

export type BookDeletePreview = z.infer<typeof BookDeletePreviewSchema>;

export const BookDeleteItemResultSchema = z.discriminatedUnion("status", [
  z.object({
    bookId: z.uuid(),
    deletedAt: z.iso.datetime(),
    purgeAt: z.iso.datetime(),
    status: z.literal("deleted"),
  }),
  z.object({
    bookId: z.uuid(),
    reasons: BookDeleteBlockReasonsSchema,
    status: z.literal("blocked"),
  }),
  z.object({ bookId: z.uuid(), status: z.literal("already_trashed") }),
  z.object({ bookId: z.uuid(), status: z.literal("unavailable") }),
]);

export type BookDeleteItemResult = z.infer<typeof BookDeleteItemResultSchema>;

export const BulkBookDeleteResultSchema = BulkActionResultSchema.omit({ items: true }).extend({
  items: z.array(BookDeleteItemResultSchema),
});

export type BulkBookDeleteResult = z.infer<typeof BulkBookDeleteResultSchema>;

export const QUEUE_VOLUME_BULK_MAX = 200;

export const UpdatePagesCountItemSchema = z.discriminatedUnion("kind", [
  z.object({
    bookId: z.uuid(),
    expectedUpdatedAt: z.iso.datetime(),
    kind: z.literal("pages_count"),
    pagesCount: BookPagesCountSchema,
  }),
  z.object({
    bookId: z.uuid(),
    expectedUpdatedAt: z.iso.datetime(),
    kind: z.literal("pages_count_unavailable"),
  }),
]);

export type UpdatePagesCountItem = z.infer<typeof UpdatePagesCountItemSchema>;

export const BulkPagesCountInputSchema = z.object({
  items: z.array(UpdatePagesCountItemSchema).min(1).max(QUEUE_VOLUME_BULK_MAX),
});

export type BulkPagesCountInput = z.infer<typeof BulkPagesCountInputSchema>;

export const BulkPagesCountFailureReasonSchema = z.enum([
  "below_current_page",
  "not_found",
  "stale",
]);

export type BulkPagesCountFailureReason = z.infer<typeof BulkPagesCountFailureReasonSchema>;

export const BulkPagesCountResultSchema = z.object({
  failed: z.array(z.object({ bookId: z.uuid(), reason: BulkPagesCountFailureReasonSchema })),
  updated: z.array(z.uuid()),
});

export type BulkPagesCountResult = z.infer<typeof BulkPagesCountResultSchema>;

export type ChangeReadingStatusInput = z.infer<typeof ChangeReadingStatusInputSchema>;

export type CreateBookInput = z.infer<typeof CreateBookInputSchema>;

export type ReadingProgressInput = z.infer<typeof ReadingProgressInputSchema>;

export type UpdateReadingProgressInput = z.infer<typeof UpdateReadingProgressInputSchema>;

const LIBRARY_PAGE_SIZE_DEFAULT = 24;
export const LIBRARY_SEARCH_MAX = 200;

export const LibrarySortSchema = z.enum([
  "created_desc",
  "created_asc",
  "updated_desc",
  "favorite_added_desc",
  "favorite_added_asc",
  "title_asc",
  "title_desc",
  "author_asc",
  "author_desc",
  "rating_desc",
  "rating_asc",
  "year_desc",
  "year_asc",
  "pages_desc",
  "pages_asc",
]);

export type LibrarySort = z.infer<typeof LibrarySortSchema>;

export const PublisherPresenceSchema = z.enum(["all", "assigned", "missing"]);

export type PublisherPresence = z.infer<typeof PublisherPresenceSchema>;

const LibraryBooksQueryFieldsSchema = z.object({
  ageCategory: queryStringArray(AgeCategorySchema),
  author: queryStringArray(z.uuid()),
  bookType: BookTypeSchema.optional(),
  format: queryStringArray(BookFormatSchema),
  genre: queryStringArray(GenreKeySchema),
  hasActiveOrder: z.stringbool().optional(),
  hasCover: z.stringbool().optional(),
  hasDedication: z.stringbool().optional(),
  hasRating: z.stringbool().optional(),
  inQueue: z.stringbool().optional(),
  isFavorite: z.stringbool().optional(),
  language: queryStringArray(BookLanguageSchema),
  notInList: z.uuid().optional(),
  owner: queryStringArray(OwnershipStatusSchema),
  ...paginationQueryFields({ pageSizeDefault: LIBRARY_PAGE_SIZE_DEFAULT }),
  pagesMax: z.coerce.number().int().optional(),
  pagesMin: z.coerce.number().int().optional(),
  publisher: queryStringArray(z.uuid()),
  publisherPresence: PublisherPresenceSchema.optional(),
  q: z.string().max(LIBRARY_SEARCH_MAX).optional(),
  ratingMax: ratingBound().optional(),
  ratingMin: ratingBound().optional(),
  searchPublisher: z.stringbool().default(true),
  sort: LibrarySortSchema.default("created_desc"),
  status: queryStringArray(ReadingStatusSchema),
  tag: queryStringArray(z.uuid()),
  yearMax: z.coerce.number().int().optional(),
  yearMin: z.coerce.number().int().optional(),
});

type LibraryRangeBounds = {
  pagesMax?: number;
  pagesMin?: number;
  ratingMax?: number;
  ratingMin?: number;
  yearMax?: number;
  yearMin?: number;
};

function refineLibraryRanges(value: LibraryRangeBounds, context: z.RefinementCtx): void {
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

  if (value.yearMin !== undefined && value.yearMax !== undefined && value.yearMin > value.yearMax) {
    context.addIssue({
      code: "custom",
      message: "yearMin must not exceed yearMax",
      path: ["yearMin"],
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
}

export const LibraryBooksQuerySchema =
  LibraryBooksQueryFieldsSchema.superRefine(refineLibraryRanges);

export type LibraryBooksQuery = z.infer<typeof LibraryBooksQuerySchema>;

export const LibraryOverviewQuerySchema = z.object({
  owner: queryStringArray(OwnershipStatusSchema),
  publisher: z.uuid().optional(),
});

export type LibraryOverviewQuery = z.infer<typeof LibraryOverviewQuerySchema>;

export const RecentPurchaseStoresQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECENT_USED_LIMIT_MAX)
    .default(RECENT_USED_LIMIT_DEFAULT),
});

export type RecentPurchaseStores = string[];

export type RecentPurchaseStoresQuery = z.infer<typeof RecentPurchaseStoresQuerySchema>;

export const PurchaseInfoViewSchema = z.object({
  currency: CurrencySchema.nullable(),
  expectedPrice: z.number().nullable(),
  note: z.string().nullable(),
  purchasedAt: z.string().nullable(),
  storeName: z.string().nullable(),
  storeUrl: z.string().nullable(),
});

export type PurchaseInfoView = z.infer<typeof PurchaseInfoViewSchema>;

export const ReadingProgressViewSchema = z.object({
  abandonedAt: z.iso.date().nullable(),
  currentPage: z.number().nullable(),
  finishedAt: z.iso.date().nullable(),
  impression: z.string().nullable(),
  lastProgressUpdateAt: z.iso.date().nullable(),
  note: z.string().nullable(),
  pausedAt: z.iso.date().nullable(),
  rating: z.number().nullable(),
  startedAt: z.iso.date().nullable(),
});

export type ReadingProgressView = z.infer<typeof ReadingProgressViewSchema>;

export const READING_HISTORY_DAYS_LIMIT_DEFAULT = 20;
export const READING_HISTORY_DAYS_LIMIT_MAX = 100;

export const ReadingActivityRangeSchema = z.enum(["7d", "14d", "all"]);

export type ReadingActivityRange = z.infer<typeof ReadingActivityRangeSchema>;

export const ReadingHistorySortSchema = z.enum(["asc", "desc"]);

export type ReadingHistorySort = z.infer<typeof ReadingHistorySortSchema>;

export const ReadingHistoryQuerySchema = z.object({
  activityRange: ReadingActivityRangeSchema.default("7d"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(READING_HISTORY_DAYS_LIMIT_MAX)
    .default(READING_HISTORY_DAYS_LIMIT_DEFAULT),
  page: z.coerce.number().int().min(1).default(1),
  sort: ReadingHistorySortSchema.default("desc"),
});

export type ReadingHistoryQuery = z.infer<typeof ReadingHistoryQuerySchema>;

export const ReadingHistoryEventViewSchema = z.object({
  date: z.iso.date(),
  id: z.string(),
  page: z.number(),
  pagesRead: z.number(),
  recordedAt: z.string(),
});

export type ReadingHistoryEventView = z.infer<typeof ReadingHistoryEventViewSchema>;

export const ReadingDaySummaryViewSchema = z.object({
  date: z.iso.date(),
  finalPage: z.number().nullable(),
  pagesRead: z.number(),
  updatesCount: z.number(),
});

export type ReadingDaySummaryView = z.infer<typeof ReadingDaySummaryViewSchema>;

export const ReadingHistorySummaryViewSchema = z.object({
  abandonedAt: z.iso.date().nullable(),
  activeDaysCount: z.number(),
  averagePagesPerActiveDay: z.number().nullable(),
  bestDay: ReadingDaySummaryViewSchema.nullable(),
  currentPage: z.number(),
  estimatedActiveDaysRemaining: z.number().nullable(),
  finishedAt: z.iso.date().nullable(),
  historyCompleteness: z.object({
    isComplete: z.boolean(),
    untrackedPages: z.number(),
  }),
  lastActivity: ReadingDaySummaryViewSchema.nullable(),
  lastProgressUpdateAt: z.iso.date().nullable(),
  pagesCount: z.number().nullable(),
  pagesRemaining: z.number().nullable(),
  pausedAt: z.iso.date().nullable(),
  progressPercent: z.number().nullable(),
  readingPeriod: z.object({
    calendarDays: z.number().nullable(),
    endDate: z.iso.date().nullable(),
    startDate: z.iso.date().nullable(),
  }),
  startedAt: z.iso.date().nullable(),
  status: ReadingStatusSchema,
  trackedPagesRead: z.number(),
  updatesCount: z.number(),
});

export type ReadingHistorySummaryView = z.infer<typeof ReadingHistorySummaryViewSchema>;

export const ReadingActivityPointViewSchema = z.object({
  date: z.iso.date(),
  finalPage: z.number().nullable(),
  hasActivity: z.boolean(),
  pagesRead: z.number(),
  startPage: z.number().nullable(),
  updatesCount: z.number(),
});

export type ReadingActivityPointView = z.infer<typeof ReadingActivityPointViewSchema>;

export const ReadingActivityViewSchema = z.object({
  from: z.iso.date().nullable(),
  points: z.array(ReadingActivityPointViewSchema),
  range: ReadingActivityRangeSchema,
  summary: z.object({
    activeDaysCount: z.number(),
    averagePagesPerActiveDay: z.number().nullable(),
    bestDay: ReadingDaySummaryViewSchema.nullable(),
    pagesRead: z.number(),
    updatesCount: z.number(),
  }),
  to: z.iso.date().nullable(),
});

export type ReadingActivityView = z.infer<typeof ReadingActivityViewSchema>;

export const ReadingHistoryDayViewSchema = z.object({
  date: z.iso.date(),
  events: z.array(ReadingHistoryEventViewSchema),
  finalPage: z.number(),
  pagesRead: z.number(),
  startPage: z.number(),
  updatesCount: z.number(),
});

export type ReadingHistoryDayView = z.infer<typeof ReadingHistoryDayViewSchema>;

export const ReadingHistoryPaginationViewSchema = z.object({
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
  limit: z.number(),
  page: z.number(),
  totalDays: z.number(),
  totalPages: z.number(),
});

export type ReadingHistoryPaginationView = z.infer<typeof ReadingHistoryPaginationViewSchema>;

export const ReadingHistoryViewSchema = z.object({
  activity: ReadingActivityViewSchema,
  history: z.object({
    days: z.array(ReadingHistoryDayViewSchema),
    pagination: ReadingHistoryPaginationViewSchema,
  }),
  summary: ReadingHistorySummaryViewSchema,
});

export type ReadingHistoryView = z.infer<typeof ReadingHistoryViewSchema>;

export const BookViewSchema = z.object({
  ageCategory: AgeCategorySchema,
  authors: z.array(BookAuthorRefSchema),
  bookType: BookTypeSchema,
  cover: MediaViewSchema.nullable().optional(),
  createdAt: z.string(),
  dedication: z.string().nullable(),
  delivery: DeliverySummaryViewSchema,
  description: z.string().nullable(),
  favoriteAddedAt: z.string().nullable(),
  formats: z.array(BookFormatSchema),
  genres: z.array(z.string()),
  hasUnreadEarlierSeriesParts: z.boolean().nullable(),
  id: z.string(),
  illustrator: z.string().nullable(),
  isbn: z.string().nullable(),
  isFavorite: z.boolean(),
  isFavoriteDedication: z.boolean(),
  isInReadingQueue: z.boolean(),
  language: BookLanguageSchema,
  lists: z.array(BookListViewSchema),
  loanInfo: LoanInfoViewSchema.nullable(),
  originalTitle: z.string().nullable(),
  ownershipStatus: OwnershipStatusSchema,
  pagesCount: z.number().nullable(),
  pagesCountUnavailable: z.boolean(),
  partNumber: z.number().nullable(),
  publicationYear: z.number().nullable(),
  publisher: BookPublisherRefSchema.nullable(),
  purchaseInfo: PurchaseInfoViewSchema.nullable(),
  queuePriority: QueuePrioritySchema.nullable(),
  queuePriorityReason: QueuePriorityReasonSchema.nullable(),
  queuePriorityReasonCustomText: z.string().nullable(),
  queuePriorityTargetDate: z.iso.date().nullable(),
  readingProgress: ReadingProgressViewSchema.nullable(),
  readingStatus: ReadingStatusSchema,
  series: SeriesViewSchema.nullable(),
  tags: z.array(TagViewSchema),
  title: z.string(),
  translator: z.string().nullable(),
  updatedAt: z.string(),
  userId: z.string(),
  wishlistAddedAt: z.string().nullable(),
});

export type BookView = z.infer<typeof BookViewSchema>;

export const BookDetailsViewSchema = BookViewSchema.extend({
  editGuard: EditBookGuardSchema.optional(),
  notesCount: z.number().int().nonnegative(),
  quotesCount: z.number().int().nonnegative(),
});

export type BookDetailsView = z.infer<typeof BookDetailsViewSchema>;

export const LibraryOverviewViewSchema = z.object({
  activeReading: z
    .object({
      book: z
        .object({
          currentPage: z.number(),
          id: z.string(),
          pagesCount: z.number(),
          title: z.string(),
        })
        .nullable(),
      pagesAhead: z.number(),
    })
    .optional(),
  genreAssignmentsTotal: z.number().int().nonnegative().optional(),
  recentlyAdded: z.array(BookViewSchema),
  summary: z.object({
    authorsCount: z.number().optional(),
    borrowed: z.number(),
    favorites: z.number(),
    finished: z.number(),
    inTransit: z.number(),
    physicallyAvailable: z.number().optional(),
    reading: z.number(),
    series: z.number(),
    seriesCount: z.number().optional(),
    solo: z.number(),
    total: z.number(),
    wantToBuy: z.number(),
    wantToRead: z.number(),
  }),
  topGenres: z.array(
    z.object({
      count: z.number(),
      key: z.string(),
      name: z.string(),
    }),
  ),
  topTags: z.array(
    TagViewSchema.extend({
      count: z.number(),
    }),
  ),
});

export type LibraryOverviewView = z.infer<typeof LibraryOverviewViewSchema>;

export const FavoritesSummaryViewSchema = z.object({
  averageRating: z.number().nullable(),
  finished: z.number(),
  reading: z.number(),
  series: z.number(),
  solo: z.number(),
  topGenres: z.array(z.object({ count: z.number().int().nonnegative(), genre: z.string() })),
  topTags: z.array(z.object({ count: z.number().int().nonnegative(), tag: z.string() })),
  total: z.number(),
  unrated: z
    .number()
    .int()
    .nonnegative()
    .describe("Count of finished favorite books without a rating"),
  wantToRead: z.number(),
});

export type FavoritesSummaryView = z.infer<typeof FavoritesSummaryViewSchema>;

export const PaginatedBooksSchema = createPaginatedSchema(BookViewSchema);

export const ListBookViewSchema = BookViewSchema.extend({ position: z.number() });

export type ListBookView = z.infer<typeof ListBookViewSchema>;

export const BookDeletionResultSchema = TrashDeletionResultSchema.extend({
  bookId: z.string(),
});

export type BookDeletionResult = z.infer<typeof BookDeletionResultSchema>;

export const TrashedBookViewSchema = z.object({
  authors: z.array(BookAuthorRefSchema),
  cover: MediaViewSchema.nullable(),
  deletedAt: z.iso.datetime(),
  id: z.string(),
  purgeAt: z.iso.datetime(),
  seriesTitle: z.string().nullable(),
  title: z.string(),
});

export type TrashedBookView = z.infer<typeof TrashedBookViewSchema>;

export const TrashedBooksQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: TRASH_PAGE_SIZE_DEFAULT }),
});

export type TrashedBooksQuery = z.infer<typeof TrashedBooksQuerySchema>;

export const PaginatedTrashedBooksSchema = createPaginatedSchema(TrashedBookViewSchema);

export type PaginatedTrashedBooks = z.infer<typeof PaginatedTrashedBooksSchema>;

export const CustomListDetailSchema = z.object({
  bookCount: z.number(),
  books: createPaginatedSchema(ListBookViewSchema),
  createdAt: z.string(),
  description: z.string().nullable(),
  id: z.string(),
  name: z.string(),
  previewCovers: z.array(MediaViewSchema),
  quickCounts: z.object({
    all: z.number().int().nonnegative(),
    favorites: z.number().int().nonnegative(),
    finished: z.number().int().nonnegative(),
    in_queue: z.number().int().nonnegative(),
    not_started: z.number().int().nonnegative(),
    reading: z.number().int().nonnegative(),
    series: z.number().int().nonnegative(),
  }),
  updatedAt: z.string(),
});

export type CustomListDetail = z.infer<typeof CustomListDetailSchema>;

export const ListOverviewViewSchema = z.object({
  currentlyReading: z
    .object({
      book: ListBookViewSchema,
      othersCount: z.number().int().nonnegative(),
    })
    .nullable(),
  distinctAuthorsCount: z.number().int().nonnegative(),
  finishedCount: z.number().int().nonnegative(),
  genreAssignmentsTotal: z.number().int().nonnegative().optional(),
  genresCount: z.number().int().nonnegative(),
  inQueueCount: z.number().int().nonnegative(),
  ownedCount: z.number().int().nonnegative(),
  pagesKnownCount: z.number().int().nonnegative(),
  seriesCount: z.number().int().nonnegative(),
  soloCount: z.number().int().nonnegative(),
  topGenres: z.array(ListGenreFacetSchema),
  totalBooks: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type ListOverviewView = z.infer<typeof ListOverviewViewSchema>;

export const BookFacetScopeSchema = z.enum([
  "all",
  "favorites",
  "my",
  "queue",
  "series",
  "wishlist",
]);

export type BookFacetScope = z.infer<typeof BookFacetScopeSchema>;

export const LibraryQuickCountScopeSchema = BookFacetScopeSchema.extract([
  "all",
  "my",
  "favorites",
]);

export type LibraryQuickCountScope = z.infer<typeof LibraryQuickCountScopeSchema>;

export const LibraryQuickCountsQuerySchema = LibraryBooksQueryFieldsSchema.omit({
  bookType: true,
  isFavorite: true,
  owner: true,
  pageNumber: true,
  pageSize: true,
  sort: true,
  status: true,
})
  .extend({
    scope: LibraryQuickCountScopeSchema.default("all").describe(
      "The book population every count runs over: the whole library, the physical library (my) or favorite books only",
    ),
  })
  .superRefine(refineLibraryRanges);

export type LibraryQuickCountsQuery = z.infer<typeof LibraryQuickCountsQuerySchema>;

export const LibraryQuickCountsSchema = z.object({
  all: CountSchema,
  borrowed: CountSchema,
  favorites: CountSchema,
  finished: CountSchema,
  in_transit: CountSchema,
  reading: CountSchema,
  series: CountSchema,
  solo: CountSchema,
  want_to_buy: CountSchema,
  want_to_read: CountSchema,
});

export type LibraryQuickCounts = z.infer<typeof LibraryQuickCountsSchema>;

export const LibraryQuickFilterKeySchema = LibraryQuickCountsSchema.keyof();

export type LibraryQuickFilterKey = z.infer<typeof LibraryQuickFilterKeySchema>;

export const BookFacetsQuerySchema = z.object({
  publisher: z.uuid().optional(),
  q: z.string().trim().min(1).max(LIBRARY_SEARCH_MAX).optional(),
  scope: BookFacetScopeSchema,
});

export type BookFacetsQuery = z.infer<typeof BookFacetsQuerySchema>;

export const BookFacetsViewSchema = z.object({
  authors: z.array(ListFacetEntrySchema),
  genres: z.array(ListGenreFacetSchema),
});

export type BookFacetsView = z.infer<typeof BookFacetsViewSchema>;

export const BOOK_CHAPTER_USAGE_MAX = 200;

export const BookChapterUsageViewSchema = z.object({
  chapter: z.string(),
  count: CountSchema,
});

export type BookChapterUsageView = z.infer<typeof BookChapterUsageViewSchema>;

export const BookChaptersViewSchema = z.object({
  chapters: z.array(BookChapterUsageViewSchema),
});

export type BookChaptersView = z.infer<typeof BookChaptersViewSchema>;
