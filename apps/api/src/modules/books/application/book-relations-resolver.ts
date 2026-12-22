import type {
  BookAuthorReference,
  CreateBookInput,
  Nullable,
  QueuePriority,
  QueuePriorityReason,
  UpdateBookInput,
} from "@app/shared";

import {
  BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE,
  BOOK_SERIES_AUTHORS_CONFLICT_MESSAGE,
  BOOK_SERIES_ERROR_CODES,
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  BOOK_TAGS_MAX_MESSAGE,
  isClosedReadingStatus,
  normalizeName,
  QueuePriorityReasonSchema,
  QueuePrioritySchema,
  ReadingStatusSchema,
  TAG_ERROR_CODES,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";

import { assertNever } from "../../../core/assert-never.js";
import { isTrashed } from "../../../core/database/soft-delete.js";
import { UNIQUE_CONSTRAINT } from "../../../core/database/unique-constraints.js";
import { BadRequestError } from "../../../core/exceptions/errors.js";
import { parseIsoDate, toNullableIsoDate } from "../../../core/iso-date.js";
import { isUniqueConstraintErrorOn } from "../../../core/prisma-errors.js";
import { AuthorsService } from "../../authors/index.js";
import { GenresService } from "../../genres/index.js";
import { ListsService } from "../../lists/index.js";
import { MediaService } from "../../media/index.js";
import { PublishersService } from "../../publishers/index.js";
import { resolveSeriesCanonicalAuthors, SeriesService } from "../../series/index.js";
import { TagsService } from "../../tags/index.js";
import { resolveBookTagsReplacement } from "../domain/book-tag-limit.js";
import { closedBookQueueError } from "../domain/closed-book-queue.js";
import {
  EMPTY_QUEUE_PRIORITY_DETAILS,
  type QueuePriorityDetails,
  type QueuePriorityDetailsInput,
  resolveQueuePriorityDetails,
} from "../domain/queue-priority.js";
import {
  areSeriesAuthorsCompatible,
  hasSameAuthors,
} from "../domain/series-author-compatibility.js";
import { BooksRepository, type BookWithRelations } from "../infrastructure/books.repository.js";

const DEFAULT_QUEUE_PRIORITY: QueuePriority = "normal";
const DUPLICATE_PART_NUMBER_MESSAGE = "A book with this part number already exists in this series";

export type QueueRemoval = {
  fromPosition: number;
};

export type ResolvedAuthors = {
  authorIds: string[];
  firstAuthorName: string;
};

export type ResolvedBookCreate = {
  authorIds: string[];
  firstAuthorName: string;
  listIds: string[];
  partNumber: Nullable<number>;
  publisherId: Nullable<string>;
  queuePosition: Nullable<number>;
  queuePriority: Nullable<QueuePriority>;
  queuePriorityReason: Nullable<QueuePriorityReason>;
  queuePriorityReasonCustomText: Nullable<string>;
  queuePriorityTargetDate: Nullable<Date>;
  seriesId: Nullable<string>;
  tagIds: string[];
};

export type ResolvedBookUpdate = {
  authorIds: string[] | undefined;
  fields: Prisma.BookUncheckedUpdateManyInput;
  listIds: string[] | undefined;
  queueRemoval: Nullable<QueueRemoval>;
  seriesPlacement: SeriesPlacement;
  tagIds: string[] | undefined;
};

export type SeriesPlacement = {
  partNumber: Nullable<number>;
  seriesId: Nullable<string>;
};

type QueuePlacement = {
  queuePosition: Nullable<number>;
  queuePriority: Nullable<QueuePriority>;
  queuePriorityReason: Nullable<QueuePriorityReason>;
  queuePriorityReasonCustomText: Nullable<string>;
  queuePriorityTargetDate: Nullable<Date>;
};

@Injectable()
export class BookRelationsResolver {
  constructor(
    private readonly booksRepository: BooksRepository,
    private readonly authorsService: AuthorsService,
    private readonly publishersService: PublishersService,
    private readonly tagsService: TagsService,
    private readonly seriesService: SeriesService,
    private readonly listsService: ListsService,
    private readonly genresService: GenresService,
    private readonly mediaService: MediaService,
  ) {}

  async assertCreatableRelations({
    input,
    userId,
  }: {
    input: CreateBookInput;
    userId: string;
  }): Promise<void> {
    await this.genresService.assertGenresSelectable(input.genres);
    if (input.coverMediaId != null) {
      await this.mediaService.assertOwned({ id: input.coverMediaId, userId });
    }
  }

  async assertUpdatableRelations(
    {
      input,
      userId,
    }: {
      input: UpdateBookInput;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    if (input.genres !== undefined) {
      await this.genresService.assertGenresSelectable(input.genres, client);
    }
    if (input.coverMediaId != null) {
      await this.mediaService.assertOwned({ id: input.coverMediaId, userId }, client);
    }
  }

  async mapSeriesPartNumberWriteError({
    error,
    excludeBookId,
    placement,
    userId,
  }: {
    error: unknown;
    excludeBookId: Nullable<string>;
    placement: SeriesPlacement;
    userId: string;
  }): Promise<unknown> {
    if (
      placement.seriesId === null ||
      placement.partNumber === null ||
      !isUniqueConstraintErrorOn(error, UNIQUE_CONSTRAINT.bookSeriesPartNumber)
    ) {
      return error;
    }

    const conflict = await this.booksRepository.findSeriesPartNumberConflict(userId, {
      excludeBookId,
      partNumber: placement.partNumber,
      seriesId: placement.seriesId,
    });
    return this.seriesPartNumberTakenError({ conflict, partNumber: placement.partNumber });
  }

  async materializeCatalogAuthors<TInput extends CreateBookInput | UpdateBookInput>(
    input: TInput,
  ): Promise<TInput> {
    return {
      ...input,
      authors: await this.materializeCatalogReferences(input.authors),
      newSeries:
        input.newSeries === undefined
          ? undefined
          : {
              ...input.newSeries,
              authors: await this.materializeCatalogReferences(input.newSeries.authors),
            },
    };
  }

  async resolveAuthors(
    {
      references,
      userId,
    }: {
      references: BookAuthorReference[];
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<ResolvedAuthors> {
    const authors = await this.authorsService.resolveReferences({ references, userId }, client);
    return {
      authorIds: authors.map((author) => author.id),
      firstAuthorName: authors[0]?.name ?? "",
    };
  }

  async resolveForCreate(
    {
      input,
      resolvedAuthors,
      userId,
    }: {
      input: CreateBookInput;
      resolvedAuthors: ResolvedAuthors;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<ResolvedBookCreate> {
    const publisherId = await this.publishersService.resolveOrCreate(
      userId,
      {
        id: input.publisherId,
        name: input.publisherName,
      },
      client,
    );

    const tagIds = await this.tagsService.resolveOrCreateMany(userId, input.tags, client);

    const listIds = await this.listsService.resolveListsForBook(
      {
        input: { listIds: input.listIds, newLists: input.newLists },
        userId,
      },
      client,
    );

    const queuePlacement = await this.resolveQueuePlacement({ input, userId }, client);

    const series =
      input.bookType === "series_part"
        ? await this.seriesService.resolveForBook(
            {
              fallbackAuthorIds: resolvedAuthors.authorIds,
              newSeries: input.newSeries,
              seriesId: input.seriesId,
              userId,
            },
            client,
          )
        : null;
    const seriesId = series?.id ?? null;
    const partNumber = input.bookType === "series_part" ? (input.partNumber ?? null) : null;

    if (series !== null) {
      this.assertSeriesAuthorsCompatible({
        bookAuthorIds: resolvedAuthors.authorIds,
        seriesAuthorIds: series.authorIds,
      });
      this.assertPartNumberWithinSeriesTotal({ partNumber, totalBooks: series.totalBooks });
    }
    await this.assertSeriesPartNumberUnique(
      {
        excludeBookId: null,
        placement: { partNumber, seriesId },
        userId,
      },
      client,
    );

    return {
      authorIds: resolvedAuthors.authorIds,
      firstAuthorName: resolvedAuthors.firstAuthorName,
      listIds,
      partNumber,
      publisherId,
      queuePosition: queuePlacement.queuePosition,
      queuePriority: queuePlacement.queuePriority,
      queuePriorityReason: queuePlacement.queuePriorityReason,
      queuePriorityReasonCustomText: queuePlacement.queuePriorityReasonCustomText,
      queuePriorityTargetDate: queuePlacement.queuePriorityTargetDate,
      seriesId,
      tagIds,
    };
  }

  async resolveForUpdate(
    {
      bookId,
      current,
      input,
      resolvedAuthors,
      userId,
    }: {
      bookId: string;
      current: BookWithRelations;
      input: UpdateBookInput;
      resolvedAuthors: ResolvedAuthors | undefined;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<ResolvedBookUpdate> {
    const fields: Prisma.BookUncheckedUpdateManyInput = {};

    let authorIds: string[] | undefined;
    if (resolvedAuthors !== undefined) {
      authorIds = resolvedAuthors.authorIds;
      fields.firstAuthorName = resolvedAuthors.firstAuthorName;
    }

    if (input.publisherId !== undefined || input.publisherName !== undefined) {
      fields.publisherId = await this.publishersService.resolveOrCreate(
        userId,
        {
          id: input.publisherId ?? undefined,
          name: input.publisherName,
        },
        client,
      );
    }

    if (input.coverMediaId !== undefined) {
      fields.coverMediaId = input.coverMediaId;
    }

    const tagIds = await this.resolveTagsForUpdate({ current, tags: input.tags, userId }, client);

    const listIds =
      input.listIds === undefined && input.newLists === undefined
        ? undefined
        : await this.listsService.resolveListsForBook(
            {
              input: { listIds: input.listIds, newLists: input.newLists },
              userId,
            },
            client,
          );

    const seriesPlacement = await this.applySeriesFields(
      {
        authorIds: authorIds ?? currentAuthorIds(current),
        current,
        fields,
        input,
        userId,
      },
      client,
    );
    const queueRemoval = await this.applyQueueFields({ current, fields, input, userId }, client);
    await this.assertSeriesPartNumberUnique(
      {
        excludeBookId: bookId,
        placement: seriesPlacement,
        userId,
      },
      client,
    );

    return { authorIds, fields, listIds, queueRemoval, seriesPlacement, tagIds };
  }

  private async applyQueueFields(
    {
      current,
      fields,
      input,
      userId,
    }: {
      current: BookWithRelations;
      fields: Prisma.BookUncheckedUpdateManyInput;
      input: UpdateBookInput;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<Nullable<QueueRemoval>> {
    if (
      input.addToReadingQueue === true &&
      isClosedReadingStatus(input.readingStatus ?? ReadingStatusSchema.parse(current.readingStatus))
    ) {
      throw closedBookQueueError();
    }

    const isQueued = current.queuePosition !== null;
    const detailsInput: QueuePriorityDetailsInput = {
      customText: input.queuePriorityReasonCustomText,
      reason: input.queuePriorityReason,
      targetDate: input.queuePriorityTargetDate,
    };

    if (input.addToReadingQueue === false) {
      fields.queuePriority = null;
      this.assignQueuePriorityDetails({
        current,
        fields,
        input: detailsInput,
        resolvedPriority: null,
      });
      if (current.queuePosition === null) {
        return null;
      }
      fields.queuePosition = null;
      return { fromPosition: current.queuePosition };
    }

    if (input.addToReadingQueue === true && !isQueued) {
      await this.booksRepository.acquireUserQueueLock(userId, client);
      const lastPosition = await this.booksRepository.maxQueuePosition(userId, client);
      const queuePriority = input.queuePriority ?? DEFAULT_QUEUE_PRIORITY;
      fields.queuePosition = lastPosition + 1;
      fields.queuePriority = queuePriority;
      this.assignQueuePriorityDetails({
        current,
        fields,
        input: detailsInput,
        resolvedPriority: queuePriority,
      });
      return null;
    }

    if (isQueued && input.queuePriority !== undefined) {
      fields.queuePriority = input.queuePriority;
      this.assignQueuePriorityDetails({
        current,
        fields,
        input: detailsInput,
        resolvedPriority: input.queuePriority,
      });
      return null;
    }

    if (
      input.queuePriorityReason !== undefined ||
      input.queuePriorityReasonCustomText !== undefined ||
      input.queuePriorityTargetDate !== undefined
    ) {
      this.assignQueuePriorityDetails({
        current,
        fields,
        input: detailsInput,
        resolvedPriority:
          current.queuePosition === null || current.queuePriority === null
            ? null
            : QueuePrioritySchema.parse(current.queuePriority),
      });
    }
    return null;
  }

  private async applySeriesFields(
    {
      authorIds,
      current,
      fields,
      input,
      userId,
    }: {
      authorIds: string[];
      current: BookWithRelations;
      fields: Prisma.BookUncheckedUpdateManyInput;
      input: UpdateBookInput;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<SeriesPlacement> {
    const authorsChanged = !hasSameAuthors(authorIds, currentAuthorIds(current));

    if (input.bookType === undefined) {
      if (authorsChanged && current.series !== null && !isTrashed(current.series)) {
        this.assertSeriesAuthorsCompatible({
          bookAuthorIds: authorIds,
          seriesAuthorIds: resolveSeriesCanonicalAuthors({
            authors: current.series.authors,
            books: current.series.books.filter((book) => book.id !== current.id),
          }).map((author) => author.id),
        });
      }
      if (current.seriesId !== null && input.partNumber !== undefined) {
        this.assertPartNumberWithinSeriesTotal({
          partNumber: input.partNumber,
          totalBooks: current.series?.totalBooks ?? null,
        });
        fields.partNumber = input.partNumber;
        return { partNumber: input.partNumber, seriesId: current.seriesId };
      }
      return { partNumber: current.partNumber, seriesId: current.seriesId };
    }

    if (input.bookType === "solo") {
      fields.seriesId = null;
      fields.partNumber = null;
      return { partNumber: null, seriesId: null };
    }

    const series = await this.seriesService.resolveForBook(
      {
        excludeBookId: current.id,
        fallbackAuthorIds: authorIds,
        newSeries: input.newSeries,
        seriesId: input.seriesId,
        userId,
      },
      client,
    );
    if (authorsChanged || series.id !== current.seriesId) {
      this.assertSeriesAuthorsCompatible({
        bookAuthorIds: authorIds,
        seriesAuthorIds: series.authorIds,
      });
    }
    const partNumber = input.partNumber ?? null;
    this.assertPartNumberWithinSeriesTotal({ partNumber, totalBooks: series.totalBooks });
    fields.seriesId = series.id;
    fields.partNumber = partNumber;
    return { partNumber, seriesId: series.id };
  }

  private assertPartNumberWithinSeriesTotal({
    partNumber,
    totalBooks,
  }: {
    partNumber: Nullable<number>;
    totalBooks: Nullable<number>;
  }): void {
    if (totalBooks === null || partNumber === null) {
      return;
    }
    if (partNumber > totalBooks) {
      throw new BadRequestError(BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE, {
        fields: [
          {
            code: BOOK_SERIES_ERROR_CODES.partNumberExceedsTotal,
            field: "partNumber",
            message: BOOK_PART_NUMBER_EXCEEDS_TOTAL_MESSAGE,
          },
        ],
      });
    }
  }

  private assertSeriesAuthorsCompatible(input: {
    bookAuthorIds: string[];
    seriesAuthorIds: string[];
  }): void {
    if (areSeriesAuthorsCompatible(input)) {
      return;
    }
    throw new BadRequestError(BOOK_SERIES_AUTHORS_CONFLICT_MESSAGE, {
      fields: [
        {
          code: BOOK_SERIES_ERROR_CODES.authorsConflict,
          field: "authors",
          message: BOOK_SERIES_AUTHORS_CONFLICT_MESSAGE,
        },
      ],
    });
  }

  private async assertSeriesPartNumberUnique(
    {
      excludeBookId,
      placement,
      userId,
    }: {
      excludeBookId: Nullable<string>;
      placement: SeriesPlacement;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    if (placement.seriesId === null || placement.partNumber === null) {
      return;
    }

    const conflict = await this.booksRepository.findSeriesPartNumberConflict(
      userId,
      {
        excludeBookId,
        partNumber: placement.partNumber,
        seriesId: placement.seriesId,
      },
      client,
    );
    if (conflict !== null) {
      throw this.seriesPartNumberTakenError({ conflict, partNumber: placement.partNumber });
    }
  }

  private assignQueuePriorityDetails({
    current,
    fields,
    input,
    resolvedPriority,
  }: {
    current: BookWithRelations;
    fields: Prisma.BookUncheckedUpdateManyInput;
    input: QueuePriorityDetailsInput;
    resolvedPriority: Nullable<QueuePriority>;
  }): void {
    const details = resolveQueuePriorityDetails({
      current: toQueuePriorityDetails(current),
      input,
      resolvedPriority,
    });
    fields.queuePriorityReason = details.reason;
    fields.queuePriorityReasonCustomText = details.customText;
    fields.queuePriorityTargetDate =
      details.targetDate === null ? null : parseIsoDate(details.targetDate);
  }

  private materializeCatalogReferences(
    references: BookAuthorReference[] | undefined,
  ): Promise<BookAuthorReference[] | undefined> {
    return references === undefined
      ? Promise.resolve(undefined)
      : this.authorsService.materializeCatalogReferences(references);
  }

  private async resolveQueuePlacement(
    { input, userId }: { input: CreateBookInput; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<QueuePlacement> {
    const detailsInput: QueuePriorityDetailsInput = {
      customText: input.queuePriorityReasonCustomText,
      reason: input.queuePriorityReason,
      targetDate: input.queuePriorityTargetDate,
    };

    if (!input.addToReadingQueue || isClosedReadingStatus(input.readingStatus)) {
      const details = resolveQueuePriorityDetails({
        current: EMPTY_QUEUE_PRIORITY_DETAILS,
        input: detailsInput,
        resolvedPriority: null,
      });
      return { queuePosition: null, queuePriority: null, ...toQueuePlacementDetails(details) };
    }

    await this.booksRepository.acquireUserQueueLock(userId, client);
    const lastPosition = await this.booksRepository.maxQueuePosition(userId, client);
    const queuePriority = input.queuePriority ?? DEFAULT_QUEUE_PRIORITY;
    const details = resolveQueuePriorityDetails({
      current: EMPTY_QUEUE_PRIORITY_DETAILS,
      input: detailsInput,
      resolvedPriority: queuePriority,
    });
    return {
      queuePosition: lastPosition + 1,
      queuePriority,
      ...toQueuePlacementDetails(details),
    };
  }

  private async resolveTagsForUpdate(
    {
      current,
      tags,
      userId,
    }: { current: BookWithRelations; tags: string[] | undefined; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<string[] | undefined> {
    if (tags === undefined) {
      return undefined;
    }
    const replacement = resolveBookTagsReplacement({
      currentNames: new Set(current.tags.map((bookTag) => bookTag.tag.normalizedName)),
      requestedNames: new Set(tags.map(normalizeName)),
    });
    switch (replacement) {
      case "limit_exceeded":
        throw new BadRequestError(BOOK_TAGS_MAX_MESSAGE, {
          fields: [
            {
              code: TAG_ERROR_CODES.bookTagLimitExceeded,
              field: "tags",
              message: BOOK_TAGS_MAX_MESSAGE,
            },
          ],
        });
      case "replace":
        return this.tagsService.resolveOrCreateMany(userId, tags, client);
      case "unchanged":
        return undefined;
      default:
        return assertNever(replacement);
    }
  }

  private seriesPartNumberTakenError({
    conflict,
    partNumber,
  }: {
    conflict: Nullable<{ id: string; title: string }>;
    partNumber: number;
  }): BadRequestError {
    return new BadRequestError(DUPLICATE_PART_NUMBER_MESSAGE, {
      fields: [
        {
          code: BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
          field: "partNumber",
          message: DUPLICATE_PART_NUMBER_MESSAGE,
          meta:
            conflict === null
              ? undefined
              : {
                  bookId: conflict.id,
                  bookTitle: conflict.title,
                  partNumber: String(partNumber),
                },
        },
      ],
    });
  }
}

function currentAuthorIds(current: BookWithRelations): string[] {
  return current.authors.map((bookAuthor) => bookAuthor.authorId);
}

function toQueuePlacementDetails(details: QueuePriorityDetails): {
  queuePriorityReason: Nullable<QueuePriorityReason>;
  queuePriorityReasonCustomText: Nullable<string>;
  queuePriorityTargetDate: Nullable<Date>;
} {
  return {
    queuePriorityReason: details.reason,
    queuePriorityReasonCustomText: details.customText,
    queuePriorityTargetDate: details.targetDate === null ? null : parseIsoDate(details.targetDate),
  };
}

function toQueuePriorityDetails(current: BookWithRelations): QueuePriorityDetails {
  return {
    customText: current.queuePriorityReasonCustomText,
    reason:
      current.queuePriorityReason === null
        ? null
        : QueuePriorityReasonSchema.parse(current.queuePriorityReason),
    targetDate: toNullableIsoDate(current.queuePriorityTargetDate),
  };
}
