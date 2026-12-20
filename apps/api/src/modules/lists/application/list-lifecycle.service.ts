import type {
  CustomListCard,
  ListDeletionPreview,
  ListDeletionResult,
  PaginatedTrashedLists,
  TrashedListsQuery,
} from "@app/shared";

import { LIST_ERROR_CODES, TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ListGoalEligibility } from "../../reading-goals/eligibility.js";

import { assertNever } from "../../../core/assert-never.js";
import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { isUniqueConstraintError } from "../../../core/prisma-errors.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { ReadingGoalListEligibilityService } from "../../reading-goals/eligibility.js";
import { toListDeletionPreview } from "../domain/list-deletion-preview.mapper.js";
import { toTrashedListView } from "../domain/trashed-list.mapper.js";
import { ListsRepository } from "../infrastructure/lists.repository.js";
import { ListPurgeScheduler } from "./list-purge.scheduler.js";
import { ListsService } from "./lists.service.js";

const LIST_LIFECYCLE_MESSAGE = {
  activeGoal: "The list has an active reading goal; finish or archive it first",
  goalStatusUnavailable:
    "The reading goals of this list could not be checked; the list was not deleted",
  nameTaken: "A list with this name already exists; rename it before restoring",
  notFound: "List not found",
} as const;

@Injectable()
export class ListLifecycleService {
  constructor(
    private readonly listsRepository: ListsRepository,
    private readonly listsService: ListsService,
    private readonly purgeScheduler: ListPurgeScheduler,
    private readonly transactionRunner: TransactionRunner,
    private readonly goalEligibilityService: ReadingGoalListEligibilityService,
  ) {}

  async listTrash({
    query,
    userId,
  }: {
    query: TrashedListsQuery;
    userId: string;
  }): Promise<PaginatedTrashedLists> {
    const { skip, take } = pageSlice(query);
    const [rows, totalCount] = await Promise.all([
      this.listsRepository.listTrashed({ skip, take, userId }),
      this.listsRepository.countTrashed({ userId }),
    ]);

    return buildPaginator({
      items: rows.map(toTrashedListView),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async previewDeletion({
    listId,
    userId,
  }: {
    listId: string;
    userId: string;
  }): Promise<ListDeletionPreview> {
    const now = new Date();
    const list = await this.listsRepository.findOwnedById({ id: listId, userId });
    if (list === null) {
      throw new NotFoundError(LIST_LIFECYCLE_MESSAGE.notFound);
    }

    const eligibility = await this.goalEligibilityService.evaluateListDeletion({
      listId,
      now,
      userId,
    });
    return toListDeletionPreview({ eligibility, listId });
  }

  async purge({ listId, userId }: { listId: string; userId: string }): Promise<void> {
    const now = new Date();
    await this.transactionRunner.run(async (tx) => {
      await this.listsRepository.acquireMembershipLock({ listId }, tx);
      const list = await this.listsRepository.findForPurge({ listId, userId }, tx);
      if (list === null || list.deletedAt === null) {
        return;
      }

      await this.listsRepository.markGoalSourcesPurged({ listId, now, userId }, tx);
      await this.listsRepository.hardDeleteIfTrashed({ listId, now, userId }, tx);
    });
  }

  async restore({
    expectedDeletedAt,
    listId,
    userId,
  }: {
    expectedDeletedAt?: string;
    listId: string;
    userId: string;
  }): Promise<CustomListCard> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    const restored = await this.restoreRow({ generation, listId, userId });
    if (restored === 0) {
      throw await this.restoreMissError({ generation, listId, userId });
    }

    await this.purgeScheduler.cancel(listId);
    return this.listsService.findCard({ listId, userId });
  }

  async softDelete({
    listId,
    userId,
  }: {
    listId: string;
    userId: string;
  }): Promise<ListDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    await this.transactionRunner.run(async (tx) => {
      await this.listsRepository.acquireMembershipLock({ listId }, tx);
      await this.assertDeletable({ listId, now: stamp.deletedAt, tx, userId });
      const affected = await this.listsRepository.softDelete({ listId, stamp, userId }, tx);
      if (affected === 0) {
        throw new NotFoundError(LIST_LIFECYCLE_MESSAGE.notFound);
      }
    });

    await this.purgeScheduler.schedule({ listId, userId });

    return {
      deletedAt: stamp.deletedAt.toISOString(),
      listId,
      purgeAt: stamp.purgeAt.toISOString(),
    };
  }

  private async assertDeletable({
    listId,
    now,
    tx,
    userId,
  }: {
    listId: string;
    now: Date;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    const list = await this.listsRepository.findOwnedById({ id: listId, userId }, tx);
    if (list === null) {
      throw new NotFoundError(LIST_LIFECYCLE_MESSAGE.notFound);
    }

    const eligibility = await this.goalEligibilityService.evaluateListDeletion({
      client: tx,
      listId,
      now,
      userId,
    });
    assertEligibleForDeletion(eligibility);
  }

  private async restoreMissError({
    generation,
    listId,
    userId,
  }: {
    generation: Date | undefined;
    listId: string;
    userId: string;
  }): Promise<HttpError> {
    if (generation === undefined) {
      return new NotFoundError(LIST_LIFECYCLE_MESSAGE.notFound);
    }
    const row = await this.listsRepository.findDeletionState({ listId, userId });
    return toRestoreMissError({
      expectedDeletedAt: generation,
      state: row === null ? null : { deletedAt: row.deletedAt, isParentActive: true },
    });
  }

  private async restoreRow({
    generation,
    listId,
    userId,
  }: {
    generation: Date | undefined;
    listId: string;
    userId: string;
  }): Promise<number> {
    try {
      return await this.transactionRunner.run(async (tx) => {
        await this.listsRepository.acquireMembershipLock({ listId }, tx);
        return this.listsRepository.restore({ expectedDeletedAt: generation, listId, userId }, tx);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(LIST_LIFECYCLE_MESSAGE.nameTaken, {
          code: TRASH_RESTORE_ERROR_CODES.nameConflict,
        });
      }
      throw error;
    }
  }
}

function assertEligibleForDeletion(eligibility: ListGoalEligibility): void {
  switch (eligibility.kind) {
    case "blocked":
      throw new ConflictError(LIST_LIFECYCLE_MESSAGE.activeGoal, {
        code: LIST_ERROR_CODES.deleteActiveGoal,
        details: { goalId: eligibility.activeGoalId },
      });
    case "eligible":
      return;
    case "unavailable":
      throw new ConflictError(LIST_LIFECYCLE_MESSAGE.goalStatusUnavailable, {
        code: LIST_ERROR_CODES.deleteGoalStatusUnavailable,
      });
    default:
      assertNever(eligibility);
  }
}
