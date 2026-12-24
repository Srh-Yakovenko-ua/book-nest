import type {
  BulkActionResult,
  BulkFavoriteInput,
  BulkListsInput,
  BulkOwnershipStatusInput,
  BulkPagesCountInput,
  BulkPagesCountResult,
  BulkReadingQueueInput,
  BulkReadingStatusInput,
  BulkTagsInput,
  QueuePriority,
  ReadingStatus,
} from "@app/shared";

import {
  isBulkOwnershipTarget,
  isClosedReadingStatus,
  normalizeName,
  ReadingStatusSchema,
} from "@app/shared";
import { Injectable } from "@nestjs/common";
import { parseISO } from "date-fns";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BulkActionSkip } from "../domain/bulk-action-result.js";
import type { BulkBookChange } from "../infrastructure/bulk-books.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError } from "../../../core/exceptions/errors.js";
import { ListsService } from "../../lists/index.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import { TagsService } from "../../tags/index.js";
import { resolveBookTagsAddition } from "../domain/book-tag-limit.js";
import { buildBulkActionResult, skipForBooks, toBulkSkip } from "../domain/bulk-action-result.js";
import { decideBulkOwnershipChange } from "../domain/bulk-ownership-decision.js";
import { canBulkAddToReadingQueue } from "../domain/bulk-queue-eligibility.js";
import { decideBulkReadingChange } from "../domain/bulk-reading-decision.js";
import { buildProgressEvent } from "../domain/reading-progress-event.js";
import { SourceListEmptiedError } from "../domain/source-list-emptied.error.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { BulkBooksRepository } from "../infrastructure/bulk-books.repository.js";
import { ReadingCycleRepository } from "../infrastructure/reading-cycle.repository.js";
import { ReadingLifecycleCoordinator } from "./reading-lifecycle.coordinator.js";

const DEFAULT_QUEUE_PRIORITY: QueuePriority = "normal";
const BULK_OWNERSHIP_TARGET_MESSAGE =
  "Bulk ownership supports only want_to_buy, owned or none; set loan and in-transit statuses on each book individually";

@Injectable()
export class BulkBooksService {
  constructor(
    private readonly bulkBooksRepository: BulkBooksRepository,
    private readonly tagsService: TagsService,
    private readonly listsService: ListsService,
    private readonly transactionRunner: TransactionRunner,
    private readonly readingGoalSyncService: ReadingGoalSyncService,
    private readonly booksRepository: BooksRepository,
    private readonly readingLifecycleCoordinator: ReadingLifecycleCoordinator,
    private readonly userSettingsContextService: UserSettingsContextService,
    private readonly readingCycleRepository: ReadingCycleRepository,
  ) {}

  async addTags({
    input,
    userId,
  }: {
    input: BulkTagsInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const requestedNames = new Set(input.tags.map(normalizeName));

    return this.transactionRunner.run(async (tx) => {
      const activeBookIds = await this.lockBooksForTagging({ bookIds: input.bookIds, userId }, tx);
      const currentNamesByBookId = await this.bulkBooksRepository.findTagNamesByBookId(
        { bookIds: activeBookIds, userId },
        tx,
      );

      const missingNamesByBookId = new Map<string, string[]>();
      const skipByBookId = new Map<string, BulkActionSkip>();
      for (const bookId of activeBookIds) {
        const addition = resolveBookTagsAddition({
          currentNames: currentNamesByBookId.get(bookId) ?? new Set<string>(),
          requestedNames,
        });
        if (addition.kind === "add") {
          missingNamesByBookId.set(bookId, addition.missingNames);
          continue;
        }
        skipByBookId.set(
          bookId,
          addition.kind === "already_set"
            ? { reasonCode: "already_set" }
            : { detailCode: "tag_limit", reasonCode: "not_eligible" },
        );
      }

      const changedBookIds = await this.linkMissingTags(
        { missingNamesByBookId, tags: input.tags, userId },
        tx,
      );
      return buildBulkActionResult({
        changedBookIds,
        requestedBookIds: input.bookIds,
        skipByBookId,
      });
    });
  }

  async addToLists({
    input,
    userId,
  }: {
    input: BulkListsInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const { activeBookIds, changedBookIds } = await this.writeListMemberships({ input, userId });

    return buildBulkActionResult({
      changedBookIds,
      requestedBookIds: input.bookIds,
      skipByBookId: skipForBooks({
        bookIds: activeBookIds,
        skip: { reasonCode: "already_set" },
      }),
    });
  }

  async addToReadingQueue({
    input,
    userId,
  }: {
    input: BulkReadingQueueInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const orderedBookIds = [...new Set(input.bookIds)];

    return this.transactionRunner.run(async (tx) => {
      await this.booksRepository.acquireUserQueueLock(userId, tx);

      const selectableBookIds =
        input.sourceListId === undefined
          ? orderedBookIds
          : await this.bulkBooksRepository.lockSourceListMembers(
              { bookIds: orderedBookIds, sourceListId: input.sourceListId, userId },
              tx,
            );
      const candidates = await this.bulkBooksRepository.findQueueCandidates(
        { bookIds: selectableBookIds, userId },
        tx,
      );
      const eligibleIds = new Set<string>();
      const skipByBookId = new Map<string, BulkActionSkip>();
      for (const candidate of candidates) {
        if (canBulkAddToReadingQueue(candidate)) {
          eligibleIds.add(candidate.id);
          continue;
        }
        skipByBookId.set(
          candidate.id,
          candidate.queuePosition === null
            ? { detailCode: "not_queueable", reasonCode: "not_eligible" }
            : { reasonCode: "already_set" },
        );
      }

      const appendedBookIds = await this.bulkBooksRepository.appendToReadingQueue(
        {
          bookIds: orderedBookIds.filter((bookId) => eligibleIds.has(bookId)),
          queuePriority: DEFAULT_QUEUE_PRIORITY,
          userId,
        },
        tx,
      );

      return buildBulkActionResult({
        changedBookIds: appendedBookIds,
        requestedBookIds: orderedBookIds,
        skipByBookId,
      });
    });
  }

  async setFavorite({
    input,
    userId,
  }: {
    input: BulkFavoriteInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const now = new Date();
    const { activeBookIds, changedBookIds } = await this.transactionRunner.run((tx) =>
      this.bulkBooksRepository.setFavorite(
        {
          bookIds: input.bookIds,
          isFavorite: input.isFavorite,
          now,
          sourceListId: input.sourceListId,
          userId,
        },
        tx,
      ),
    );

    return buildBulkActionResult({
      changedBookIds,
      requestedBookIds: input.bookIds,
      skipByBookId: skipForBooks({
        bookIds: activeBookIds,
        skip: { reasonCode: "already_set" },
      }),
    });
  }

  async setOwnershipStatus({
    input,
    userId,
  }: {
    input: BulkOwnershipStatusInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const target = input.ownershipStatus;
    if (!isBulkOwnershipTarget(target)) {
      throw new BadRequestError(BULK_OWNERSHIP_TARGET_MESSAGE);
    }

    const orderedBookIds = [...new Set(input.bookIds)].sort();
    const now = new Date();

    return this.transactionRunner.run(async (tx) => {
      const snapshots = await this.bulkBooksRepository.lockOwnershipSnapshots(
        { bookIds: orderedBookIds, userId },
        tx,
      );

      const changedBookIds: string[] = [];
      const skipByBookId = new Map<string, BulkActionSkip>();
      for (const snapshot of snapshots) {
        const decision = decideBulkOwnershipChange({
          expectedSource: input.expectedSource,
          now,
          snapshot,
          target,
        });
        if (decision.outcome === "skip") {
          skipByBookId.set(snapshot.id, toBulkSkip(decision.reason));
          continue;
        }
        const outcome = await this.booksRepository.applyOwnershipChange(
          userId,
          snapshot.id,
          decision.patch,
          { expectedStatuses: [snapshot.ownershipStatus] },
          tx,
        );
        if (outcome === "applied") {
          changedBookIds.push(snapshot.id);
          continue;
        }
        skipByBookId.set(
          snapshot.id,
          outcome === "status-conflict"
            ? toBulkSkip("source-changed")
            : { reasonCode: "not_eligible" },
        );
      }

      return buildBulkActionResult({
        changedBookIds,
        requestedBookIds: input.bookIds,
        skipByBookId,
      });
    });
  }

  async setReadingStatus({
    input,
    userId,
  }: {
    input: BulkReadingStatusInput;
    userId: string;
  }): Promise<BulkActionResult> {
    const ownedBookIds = await this.bulkBooksRepository.findOwnedIds({
      bookIds: input.bookIds,
      userId,
    });
    if (ownedBookIds.length === 0) {
      return buildBulkActionResult({
        changedBookIds: [],
        requestedBookIds: input.bookIds,
        skipByBookId: new Map(),
      });
    }

    const today = await this.userSettingsContextService.today(userId);
    const orderedBookIds = [...ownedBookIds].sort();
    const target = input.readingStatus;

    return this.transactionRunner.run(async (tx) => {
      if (isClosedReadingStatus(target)) {
        await this.booksRepository.acquireUserQueueLock(userId, tx);
      }
      for (const bookId of orderedBookIds) {
        await this.booksRepository.acquireBookLock(bookId, tx);
      }

      const changedBookIds: string[] = [];
      const skipByBookId = new Map<string, BulkActionSkip>();
      for (const bookId of orderedBookIds) {
        const outcome = await this.applyReadingStatus({ bookId, target, today, tx, userId });
        if (outcome === "changed") {
          changedBookIds.push(bookId);
          continue;
        }
        skipByBookId.set(bookId, outcome);
      }

      if (changedBookIds.length > 0) {
        await this.readingGoalSyncService.syncBooks({
          bookIds: changedBookIds,
          client: tx,
          userId,
        });
      }

      return buildBulkActionResult({
        changedBookIds,
        requestedBookIds: input.bookIds,
        skipByBookId,
      });
    });
  }

  async updatePagesCount({
    input,
    userId,
  }: {
    input: BulkPagesCountInput;
    userId: string;
  }): Promise<BulkPagesCountResult> {
    return this.transactionRunner.run(async (tx) => {
      const ownedBookIds = await this.bulkBooksRepository.findOwnedIds(
        { bookIds: input.items.map((item) => item.bookId), userId },
        tx,
      );
      for (const bookId of [...ownedBookIds].sort()) {
        await this.booksRepository.acquireBookLock(bookId, tx);
      }
      const snapshots = await this.bulkBooksRepository.findPagesCountSnapshots(
        { bookIds: ownedBookIds, userId },
        tx,
      );
      const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

      const failed: BulkPagesCountResult["failed"] = [];
      const updated: string[] = [];

      for (const item of input.items) {
        const snapshot = snapshotById.get(item.bookId);
        if (snapshot === undefined) {
          failed.push({ bookId: item.bookId, reason: "not_found" });
          continue;
        }
        if (snapshot.updatedAt.toISOString() !== item.expectedUpdatedAt) {
          failed.push({ bookId: item.bookId, reason: "stale" });
          continue;
        }
        const expectedUpdatedAt = parseISO(item.expectedUpdatedAt);
        if (item.kind === "pages_count") {
          if (snapshot.currentPage !== null && snapshot.currentPage > item.pagesCount) {
            failed.push({ bookId: item.bookId, reason: "below_current_page" });
            continue;
          }
          const changed = await this.bulkBooksRepository.setPagesCount(
            { bookId: item.bookId, expectedUpdatedAt, pagesCount: item.pagesCount, userId },
            tx,
          );
          if (changed === 0) {
            failed.push({ bookId: item.bookId, reason: "stale" });
            continue;
          }
          updated.push(item.bookId);
          continue;
        }
        const changed = await this.bulkBooksRepository.markPagesCountUnavailable(
          { bookId: item.bookId, expectedUpdatedAt, userId },
          tx,
        );
        if (changed === 0) {
          failed.push({ bookId: item.bookId, reason: "stale" });
          continue;
        }
        updated.push(item.bookId);
      }

      return { failed, updated };
    });
  }

  private async applyReadingStatus({
    bookId,
    target,
    today,
    tx,
    userId,
  }: {
    bookId: string;
    target: ReadingStatus;
    today: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<"changed" | BulkActionSkip> {
    const book = await this.booksRepository.findOwnedById(userId, bookId, tx);
    if (book === null) {
      return { reasonCode: "unavailable" };
    }

    const currentStatus = ReadingStatusSchema.parse(book.readingStatus);
    const { activeCycle } = await this.readingCycleRepository.findContext({ bookId, userId }, tx);
    const decision = decideBulkReadingChange({
      date: today,
      snapshot: {
        activeCycle,
        pagesCount: book.pagesCount,
        progress: book.readingProgress,
        readingStatus: currentStatus,
      },
      target,
    });
    if (decision.outcome === "skip") {
      return toBulkSkip(decision.reason);
    }

    await this.booksRepository.applyReadingChange(userId, bookId, decision.patch, tx);

    await this.readingLifecycleCoordinator.apply(
      {
        bookId,
        currentStatus,
        date: today,
        event: buildProgressEvent({
          previousPage: book.readingProgress?.currentPage ?? 0,
          resolvedPage: decision.patch.progress.currentPage,
          updateDate: today,
        }),
        existingStartedAt: book.readingProgress?.startedAt ?? null,
        rating: book.readingProgress?.rating ?? null,
        targetStatus: target,
        userId,
      },
      tx,
    );

    return "changed";
  }

  private async linkMissingTags(
    {
      missingNamesByBookId,
      tags,
      userId,
    }: { missingNamesByBookId: ReadonlyMap<string, string[]>; tags: string[]; userId: string },
    tx: Prisma.TransactionClient,
  ): Promise<string[]> {
    if (missingNamesByBookId.size === 0) {
      return [];
    }
    const neededNames = new Set([...missingNamesByBookId.values()].flat());
    const neededTags = tags.filter((tag) => neededNames.has(normalizeName(tag)));
    const tagIds = await this.tagsService.resolveOrCreateMany(userId, neededTags, tx);
    const bookIdsByName = new Map<string, string[]>();
    for (const [bookId, missingNames] of missingNamesByBookId) {
      for (const name of missingNames) {
        bookIdsByName.set(name, [...(bookIdsByName.get(name) ?? []), bookId]);
      }
    }
    const links = tagIds.flatMap((tagId, index) => {
      const tag = neededTags[index];
      const bookIds = tag === undefined ? [] : (bookIdsByName.get(normalizeName(tag)) ?? []);
      return bookIds.map((bookId) => ({ bookId, tagId }));
    });
    return this.bulkBooksRepository.addTagLinks(links, tx);
  }

  private async lockBooksForTagging(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    tx: Prisma.TransactionClient,
  ): Promise<string[]> {
    const ownedBookIds = await this.bulkBooksRepository.findOwnedIds({ bookIds, userId }, tx);
    for (const bookId of [...ownedBookIds].sort()) {
      await this.booksRepository.acquireBookLock(bookId, tx);
    }
    return this.booksRepository.lockActiveOwnedBooks({ bookIds: ownedBookIds, userId }, tx);
  }

  private async writeListMemberships({
    input,
    userId,
  }: {
    input: BulkListsInput;
    userId: string;
  }): Promise<BulkBookChange> {
    const { sourceListId } = input;
    const now = new Date();
    try {
      return await this.transactionRunner.run(async (tx) => {
        const ownedBookIds = await this.bulkBooksRepository.findOwnedIds(
          { bookIds: input.bookIds, sourceListId, userId },
          tx,
        );
        if (ownedBookIds.length === 0) {
          return { activeBookIds: [], changedBookIds: [] };
        }
        const listIds = await this.listsService.resolveListsForBook(
          { input: { listIds: input.listIds, newLists: input.newLists }, userId },
          tx,
        );
        if (listIds.length === 0) {
          return { activeBookIds: ownedBookIds, changedBookIds: [] };
        }
        const change = await this.bulkBooksRepository.addToLists(
          { bookIds: ownedBookIds, listIds, now, sourceListId, userId },
          tx,
        );
        if (sourceListId !== undefined && change.activeBookIds.length === 0) {
          throw new SourceListEmptiedError();
        }
        return change;
      });
    } catch (error) {
      if (error instanceof SourceListEmptiedError) {
        return { activeBookIds: [], changedBookIds: [] };
      }
      throw error;
    }
  }
}
