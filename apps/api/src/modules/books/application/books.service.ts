import type {
  BookDetailsView,
  BookView,
  CreateBookInput,
  Nullable,
  OwnershipStatus,
  ReadingStatus,
  UpdateBookInput,
} from "@app/shared";

import { isClosedReadingStatus, ReadingStatusSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReadingLifecycleDates } from "../domain/reading-lifecycle-date.js";

import {
  HEAVY_TRANSACTION_OPTIONS,
  TransactionRunner,
} from "../../../core/database/transaction-runner.js";
import { NotFoundError } from "../../../core/exceptions/errors.js";
import { parseIsoDate, toCreateDate } from "../../../core/iso-date.js";
import { SingleBookOrderService } from "../../delivery/index.js";
import { LoanContactResolver } from "../../loans/index.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import {
  buildDeliveryInfoData,
  buildLoanInfoData,
  buildPurchaseInfoData,
  buildReadingProgressData,
  ownershipStatusKeepsPurchase,
  ownershipStatusUsesDelivery,
  ownershipStatusUsesLoan,
  readingStatusUsesProgress,
  resolveDeliveryBlock,
  resolveLoanBlock,
  resolvePurchaseBlock,
} from "../domain/book-blocks.js";
import { assertBookEditGuard, buildBookEditGuard } from "../domain/book-edit-guard.js";
import {
  applyDedicationFields,
  applyFavoriteDedicationFields,
  applyFavoriteFields,
  applyWishlistFields,
  assignScalarFields,
  normalizeDedication,
} from "../domain/book-update-fields.js";
import {
  assertCurrentPageWithinPages,
  assertLoanPersonPresent,
} from "../domain/book-update-guards.js";
import { resolveOwnershipEdit } from "../domain/book-update-ownership.js";
import { resolveUpdateReadingProgressBlock } from "../domain/book-update-reading-progress.js";
import { resolveFavoriteChange } from "../domain/favorite.js";
import { resolveReadingLifecycleDate } from "../domain/reading-lifecycle-date.js";
import { resolveWishlistAddedAtChange } from "../domain/wishlist-added-at.js";
import {
  BooksRepository,
  type BookWithRelations,
  type LoanBlockChange,
  type UpdateBookData,
} from "../infrastructure/books.repository.js";
import { BookCoverCleanup } from "./book-cover-cleanup.js";
import { BookRelationsResolver, type SeriesPlacement } from "./book-relations-resolver.js";
import { BookViewAssembler } from "./book-view-assembler.js";
import { ReadingLifecycleCoordinator } from "./reading-lifecycle.coordinator.js";

type BookUpdateAttempt = {
  previousCoverMediaId: Nullable<string>;
  seriesPlacement: SeriesPlacement;
};

type LifecycleEdit = {
  currentStatus: ReadingStatus;
  targetStatus: ReadingStatus;
};

const UNSTARTED_UPDATE_ATTEMPT: BookUpdateAttempt = {
  previousCoverMediaId: null,
  seriesPlacement: { partNumber: null, seriesId: null },
};

@Injectable()
export class BooksService {
  constructor(
    private readonly booksRepository: BooksRepository,
    private readonly relationsResolver: BookRelationsResolver,
    private readonly viewAssembler: BookViewAssembler,
    private readonly coverCleanup: BookCoverCleanup,
    private readonly singleBookOrderService: SingleBookOrderService,
    private readonly transactionRunner: TransactionRunner,
    private readonly readingGoalSyncService: ReadingGoalSyncService,
    private readonly loanContactResolver: LoanContactResolver,
    private readonly readingLifecycleCoordinator: ReadingLifecycleCoordinator,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async create(userId: string, requested: CreateBookInput): Promise<BookView> {
    const now = new Date();
    const today = await this.userSettingsContextService.today(userId);
    const input = await this.relationsResolver.materializeCatalogAuthors(requested);
    const favoriteChange = resolveFavoriteChange({ current: false, next: input.isFavorite, now });
    const wishlistChange = resolveWishlistAddedAtChange({
      current: null,
      next: input.ownershipStatus,
      now,
    });

    const deliveryDraft =
      ownershipStatusUsesDelivery(input.ownershipStatus) && input.deliveryInfo !== undefined
        ? buildDeliveryInfoData(input.deliveryInfo)
        : null;
    const loanInfoInput =
      ownershipStatusUsesLoan(input.ownershipStatus) && input.loanInfo !== undefined
        ? input.loanInfo
        : null;
    const purchaseInfo =
      ownershipStatusKeepsPurchase(input.ownershipStatus) && input.purchaseInfo !== undefined
        ? buildPurchaseInfoData(input.purchaseInfo)
        : null;
    const readingProgress =
      readingStatusUsesProgress(input.readingStatus) && input.readingProgress !== undefined
        ? buildReadingProgressData(input.readingProgress)
        : null;

    await this.relationsResolver.assertCreatableRelations({ input, userId });

    let placement: SeriesPlacement = { partNumber: null, seriesId: null };
    let book: BookWithRelations;
    try {
      book = await this.transactionRunner.run(async (client) => {
        const resolvedAuthors = await this.relationsResolver.resolveAuthors(
          { references: input.authors, userId },
          client,
        );
        const resolved = await this.relationsResolver.resolveForCreate(
          { input, resolvedAuthors, userId },
          client,
        );
        placement = { partNumber: resolved.partNumber, seriesId: resolved.seriesId };

        const loanInfo =
          loanInfoInput === null
            ? null
            : buildLoanInfoData({
                loanContact: await this.loanContactResolver.resolve(
                  {
                    attached: null,
                    loanContactId: loanInfoInput.loanContactId,
                    personName: loanInfoInput.personName,
                    userId,
                  },
                  client,
                ),
                loanInfo: loanInfoInput,
              });

        const created = await this.booksRepository.create(
          userId,
          {
            ageCategory: input.ageCategory,
            authorIds: resolved.authorIds,
            coverMediaId: input.coverMediaId ?? null,
            dedication: normalizeDedication(input.dedication ?? null),
            description: input.description ?? null,
            favoriteAddedAt: favoriteChange?.favoriteAddedAt ?? null,
            firstAuthorName: resolved.firstAuthorName,
            formats: input.formats,
            genres: input.genres,
            illustrator: input.illustrator ?? null,
            isbn: input.isbn ?? null,
            isFavorite: input.isFavorite,
            language: input.language,
            listIds: resolved.listIds,
            loanInfo,
            originalTitle: input.originalTitle ?? null,
            ownershipStatus: input.ownershipStatus,
            pagesCount: input.pagesCount ?? null,
            partNumber: resolved.partNumber,
            publicationYear: input.publicationYear ?? null,
            publisherId: resolved.publisherId,
            purchaseInfo,
            queuePosition: resolved.queuePosition,
            queuePriority: resolved.queuePriority,
            queuePriorityReason: resolved.queuePriorityReason,
            queuePriorityReasonCustomText: resolved.queuePriorityReasonCustomText,
            queuePriorityTargetDate: resolved.queuePriorityTargetDate,
            readingProgress,
            readingStatus: input.readingStatus,
            seriesId: resolved.seriesId,
            tagIds: resolved.tagIds,
            title: input.title,
            translator: input.translator ?? null,
            wishlistAddedAt: wishlistChange?.wishlistAddedAt ?? null,
          },
          now,
          client,
        );
        await this.readingLifecycleCoordinator.apply(
          {
            bookId: created.id,
            currentStatus: "not_started",
            date: resolveReadingLifecycleDate({
              dates: toLifecycleDates(readingProgress),
              readingStatus: input.readingStatus,
              today,
            }),
            event: null,
            existingStartedAt: readingProgress?.startedAt ?? null,
            rating: readingProgress?.rating ?? null,
            targetStatus: input.readingStatus,
            userId,
          },
          client,
        );

        if (deliveryDraft === null) {
          return created;
        }

        await this.singleBookOrderService.create(
          { bookId: created.id, draft: deliveryDraft, userId },
          client,
        );
        return this.booksRepository.findOwnedByIdOrThrow(userId, created.id, client);
      }, HEAVY_TRANSACTION_OPTIONS);
    } catch (error) {
      throw await this.relationsResolver.mapSeriesPartNumberWriteError({
        error,
        excludeBookId: null,
        placement,
        userId,
      });
    }

    return this.viewAssembler.viewOf({ book, today: parseIsoDate(today) });
  }

  async getById(userId: string, bookId: string): Promise<BookDetailsView> {
    const book = await this.booksRepository.findOwnedById(userId, bookId);
    if (book === null) {
      throw new NotFoundError("Book not found");
    }

    const [notesCount, quotesCount, toBookView] = await Promise.all([
      this.booksRepository.countActiveBookNotes({ bookId, userId }),
      this.booksRepository.countActiveBookQuotes({ bookId, userId }),
      this.viewAssembler.forUser(userId),
    ]);
    return { ...toBookView(book), editGuard: buildBookEditGuard(book), notesCount, quotesCount };
  }

  async update(userId: string, bookId: string, input: UpdateBookInput): Promise<BookView> {
    const now = new Date();
    const today = await this.userSettingsContextService.today(userId);
    const edit = await this.relationsResolver.materializeCatalogAuthors(input);

    let attempt: BookUpdateAttempt = UNSTARTED_UPDATE_ATTEMPT;
    let book: BookWithRelations;
    try {
      book = await this.transactionRunner.run(async (client) => {
        const current = await this.lockForUpdate({ bookId, client, input: edit, userId });
        attempt = { ...UNSTARTED_UPDATE_ATTEMPT, previousCoverMediaId: current.coverMediaId };

        assertBookEditGuard({ book: current, input: edit });
        assertCurrentPageWithinPages({ current, input: edit });
        const ownership = resolveOwnershipEdit({ current, input: edit });
        if (ownership.touchesLoan) {
          assertLoanPersonPresent({
            current,
            input: edit,
            ownershipStatus: ownership.ownershipStatus,
          });
        }
        await this.relationsResolver.assertUpdatableRelations({ input: edit, userId }, client);

        const lifecycle = resolveLifecycleEdit({ current, input: edit });
        const readingProgressBlock: UpdateBookData["readingProgress"] =
          lifecycle === null
            ? { skip: true }
            : resolveUpdateReadingProgressBlock({
                confirmedLosses: edit.confirmedLosses ?? [],
                date: today,
                locked: {
                  pagesCount: current.pagesCount,
                  progress: current.readingProgress,
                  readingStatus: lifecycle.currentStatus,
                },
                readingProgress: edit.readingProgress,
                targetStatus: lifecycle.targetStatus,
              });

        const resolvedAuthors =
          edit.authors === undefined
            ? undefined
            : await this.relationsResolver.resolveAuthors(
                { references: edit.authors, userId },
                client,
              );
        const resolved = await this.relationsResolver.resolveForUpdate(
          { bookId, current, input: edit, resolvedAuthors, userId },
          client,
        );
        attempt = {
          previousCoverMediaId: current.coverMediaId,
          seriesPlacement: resolved.seriesPlacement,
        };

        const fields = resolved.fields;
        assignScalarFields({ fields, input: edit });
        applyFavoriteFields({ current, fields, input: edit, now });
        applyFavoriteDedicationFields({ fields, input: edit });
        applyDedicationFields({ current, fields, input: edit });
        applyWishlistFields({ current, fields, input: edit, now });

        if (ownership.touchesDelivery) {
          await this.singleBookOrderService.applyBlock(
            {
              bookId,
              change: resolveDeliveryBlock({
                deliveryInfo: edit.deliveryInfo,
                now,
                ownershipStatus: ownership.ownershipStatus,
              }),
              userId,
            },
            client,
          );
        }

        const updated = await this.booksRepository.updateOwned(
          userId,
          bookId,
          {
            authorIds: resolved.authorIds,
            fields,
            listIds: resolved.listIds,
            loanInfo: ownership.touchesLoan
              ? await this.resolveLoanChange({
                  client,
                  current,
                  input: edit,
                  now,
                  ownershipStatus: ownership.ownershipStatus,
                  userId,
                })
              : { kind: "skip" },
            purchaseInfo: ownership.touchesPurchase
              ? resolvePurchaseBlock({
                  ownershipStatus: ownership.ownershipStatus,
                  purchaseInfo: edit.purchaseInfo,
                })
              : { skip: true },
            queueRemoval: resolved.queueRemoval,
            readingProgress: readingProgressBlock,
            tagIds: resolved.tagIds,
          },
          now,
          client,
        );

        if (lifecycle !== null) {
          const dates = mergeLifecycleDates({
            current: current.readingProgress,
            input: edit.readingProgress,
          });
          await this.readingLifecycleCoordinator.apply(
            {
              bookId,
              correctedStartedAt: toCreateDate(edit.readingProgress?.startedAt) ?? undefined,
              currentStatus: lifecycle.currentStatus,
              date: resolveReadingLifecycleDate({
                dates,
                readingStatus: lifecycle.targetStatus,
                today,
              }),
              event: null,
              existingStartedAt: dates.startedAt,
              rating: overrideOmitted(
                edit.readingProgress?.rating,
                current.readingProgress?.rating ?? null,
              ),
              targetStatus: lifecycle.targetStatus,
              userId,
            },
            client,
          );
        }

        await this.readingGoalSyncService.syncBooks({ bookIds: [bookId], client, userId });

        return updated;
      }, HEAVY_TRANSACTION_OPTIONS);
    } catch (error) {
      throw await this.relationsResolver.mapSeriesPartNumberWriteError({
        error,
        excludeBookId: bookId,
        placement: attempt.seriesPlacement,
        userId,
      });
    }

    const { previousCoverMediaId } = attempt;
    if (
      edit.coverMediaId !== undefined &&
      previousCoverMediaId !== null &&
      previousCoverMediaId !== edit.coverMediaId
    ) {
      await this.coverCleanup.deleteIfOrphaned({ mediaId: previousCoverMediaId, userId });
    }

    return this.viewAssembler.viewOf({ book, today: parseIsoDate(today) });
  }

  private async lockForUpdate({
    bookId,
    client,
    input,
    userId,
  }: {
    bookId: string;
    client: Prisma.TransactionClient;
    input: UpdateBookInput;
    userId: string;
  }): Promise<BookWithRelations> {
    const touchesQueue =
      input.addToReadingQueue !== undefined ||
      (input.readingStatus !== undefined && isClosedReadingStatus(input.readingStatus));
    if (touchesQueue) {
      await this.booksRepository.acquireUserQueueLock(userId, client);
    }
    await this.booksRepository.acquireBookLock(bookId, client);

    const lockedBookIds = await this.booksRepository.lockActiveOwnedBooks(
      { bookIds: [bookId], userId },
      client,
    );
    if (lockedBookIds.length === 0) {
      throw new NotFoundError("Book not found");
    }
    return this.booksRepository.findOwnedByIdOrThrow(userId, bookId, client);
  }

  private async resolveLoanChange({
    client,
    current,
    input,
    now,
    ownershipStatus,
    userId,
  }: {
    client: Prisma.TransactionClient;
    current: BookWithRelations;
    input: UpdateBookInput;
    now: Date;
    ownershipStatus: OwnershipStatus;
    userId: string;
  }): Promise<LoanBlockChange> {
    const { loanInfo } = input;
    if (loanInfo === undefined || !ownershipStatusUsesLoan(ownershipStatus)) {
      return resolveLoanBlock({ now, ownershipStatus, resolvedLoanInfo: null });
    }

    const loanContact = await this.loanContactResolver.resolve(
      {
        attached: current.loans[0] ?? null,
        loanContactId: loanInfo.loanContactId,
        personName: loanInfo.personName,
        userId,
      },
      client,
    );
    return resolveLoanBlock({
      now,
      ownershipStatus,
      resolvedLoanInfo: { loanContact, loanInfo },
    });
  }
}

function mergeLifecycleDates({
  current,
  input,
}: {
  current: Nullable<ReadingLifecycleDates>;
  input: UpdateBookInput["readingProgress"];
}): ReadingLifecycleDates {
  const base = toLifecycleDates(current);
  if (input === undefined || input === null) {
    return base;
  }

  return {
    abandonedAt: overrideDate(input.abandonedAt, base.abandonedAt),
    finishedAt: overrideDate(input.finishedAt, base.finishedAt),
    pausedAt: overrideDate(input.pausedAt, base.pausedAt),
    startedAt: overrideDate(input.startedAt, base.startedAt),
  };
}

function overrideDate(
  value: Nullable<string> | undefined,
  fallback: Nullable<Date>,
): Nullable<Date> {
  return value === undefined ? fallback : toCreateDate(value);
}

function overrideOmitted<TValue>(value: TValue | undefined, fallback: TValue): TValue {
  return value === undefined ? fallback : value;
}

function resolveLifecycleEdit({
  current,
  input,
}: {
  current: BookWithRelations;
  input: UpdateBookInput;
}): Nullable<LifecycleEdit> {
  if (input.readingStatus === undefined && input.readingProgress === undefined) {
    return null;
  }
  const currentStatus = ReadingStatusSchema.parse(current.readingStatus);
  return { currentStatus, targetStatus: input.readingStatus ?? currentStatus };
}

function toLifecycleDates(progress: Nullable<ReadingLifecycleDates>): ReadingLifecycleDates {
  return {
    abandonedAt: progress?.abandonedAt ?? null,
    finishedAt: progress?.finishedAt ?? null,
    pausedAt: progress?.pausedAt ?? null,
    startedAt: progress?.startedAt ?? null,
  };
}
