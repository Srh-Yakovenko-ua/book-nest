import type {
  CreateReadingGoalInput,
  Nullable,
  ReadingGoalStatus,
  ReadingGoalView,
  UpdateReadingGoalInput,
} from "@app/shared";

import { READING_GOAL_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { isEqual } from "date-fns";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReadingGoalWithList } from "../infrastructure/reading-goals.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { isUniqueConstraintErrorOn } from "../../../core/prisma-errors.js";
import { ListsService } from "../../lists/index.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { isReadingGoalSourceListInactive } from "../domain/reading-goal-source-list.js";
import { ACTIVE_LIST_GOAL_INDEX, READING_GOAL_MESSAGE } from "../domain/reading-goal.constants.js";
import { ReadingGoalsRepository } from "../infrastructure/reading-goals.repository.js";
import { ReadingGoalActivityRecorder } from "./reading-goal-activity.recorder.js";
import { ReadingGoalInputValidator } from "./reading-goal-input.validator.js";
import { ReadingGoalSnapshotService } from "./reading-goal-snapshot.service.js";
import { ReadingGoalViewBuilder } from "./reading-goal-view.builder.js";

type CreateInput = {
  input: CreateReadingGoalInput;
  listId: string;
  userId: string;
};

type GoalCommand = {
  goalId: string;
  userId: string;
};

type UpdateInput = GoalCommand & {
  input: UpdateReadingGoalInput;
};

@Injectable()
export class ReadingGoalsService {
  constructor(
    private readonly readingGoalsRepository: ReadingGoalsRepository,
    private readonly listsService: ListsService,
    private readonly viewBuilder: ReadingGoalViewBuilder,
    private readonly transactionRunner: TransactionRunner,
    private readonly inputValidator: ReadingGoalInputValidator,
    private readonly snapshotService: ReadingGoalSnapshotService,
    private readonly activityRecorder: ReadingGoalActivityRecorder,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async archive({ goalId, userId }: GoalCommand): Promise<ReadingGoalView> {
    const now = new Date();
    const goal = await this.findOwnedOrThrow({ goalId, userId });
    const { timeZone, today } = await this.userSettingsContextService.calendar({ now, userId });
    if (goal.archivedAt !== null) {
      return this.viewBuilder.build({ goal, timeZone, today });
    }

    const archived = await this.transactionRunner.run(async (tx) => {
      await this.snapshotService.lockQualifications({ goalId, listId: null, tx, userId });
      const stamped = await this.readingGoalsRepository.archive(
        { archivedAt: now, goalId, userId },
        tx,
      );
      const current = await this.findOwnedOrThrow({ goalId, userId }, tx);
      if (stamped === 1) {
        const changes = await this.snapshotService.resync({ goal: current, timeZone, tx });
        await this.activityRecorder.recordArchive({ changes, goal: current, timeZone, today, tx });
      }
      return current;
    });

    return this.viewBuilder.build({ goal: archived, timeZone, today });
  }

  async create({ input, listId, userId }: CreateInput): Promise<ReadingGoalView> {
    const now = new Date();
    await this.listsService.assertOwned({ listId, userId });
    const { timeZone, today } = await this.userSettingsContextService.calendar({ now, userId });
    const deadline = this.inputValidator.assertFutureDeadline({ deadline: input.deadline, today });

    const created = await this.transactionRunner.run(async (tx) => {
      await this.lockActiveSourceList({ listId, tx, userId });
      const existing = await this.readingGoalsRepository.findActiveByListId({ listId, userId }, tx);
      await this.snapshotService.lockQualifications({
        goalId: existing?.id ?? null,
        listId,
        tx,
        userId,
      });
      if (existing !== null) {
        await this.archiveSuperseded({ existing, now, timeZone, today, tx, userId });
      }
      const candidates = await this.readingGoalsRepository.findActiveListBooks(
        { listId, userId },
        tx,
      );
      this.inputValidator.assertTargetWithinBooks({
        bookCount: candidates.length,
        targetCount: input.targetCount,
      });
      const goal = await this.createGoal({
        data: { deadline, name: input.name ?? null, targetCount: input.targetCount },
        listId,
        tx,
        userId,
      });
      await this.snapshotService.seed({ candidates, goal, timeZone, tx });
      await this.activityRecorder.recordCreation({ goal, timeZone, today, tx });
      return goal;
    });

    return this.viewBuilder.build({ goal: created, timeZone, today });
  }

  async delete({ goalId, userId }: GoalCommand): Promise<void> {
    const deleted = await this.readingGoalsRepository.deleteOwned({ goalId, userId });
    if (deleted === 0) {
      throw new NotFoundError(READING_GOAL_MESSAGE.notFound);
    }
  }

  async update({ goalId, input, userId }: UpdateInput): Promise<ReadingGoalView> {
    const now = new Date();
    const requested = await this.findOwnedOrThrow({ goalId, userId });
    assertNotArchived(requested);
    const { timeZone, today } = await this.userSettingsContextService.calendar({ now, userId });
    const updated = await this.transactionRunner.run(async (tx) => {
      const previous = await this.lockSourceAndReread({ goal: requested, tx, userId });
      const guardedStatus = await this.statusGuardedByInactiveSource({
        goal: previous,
        input,
        timeZone,
        today,
        tx,
      });
      const data = await this.inputValidator.buildUpdateData({ goal: previous, input, today, tx });
      const goal = await this.readingGoalsRepository.update({ data, goalId, userId }, tx);
      if (goal === null) {
        throw new NotFoundError(READING_GOAL_MESSAGE.notFound);
      }
      const changes = deadlineChanged({ goal, previous })
        ? await this.snapshotService.resync({ goal, timeZone, tx })
        : [];
      await this.assertNotReactivated({ goal, guardedStatus, timeZone, today, tx });
      await this.activityRecorder.recordUpdate({ changes, goal, previous, timeZone, today, tx });
      return goal;
    });

    return this.viewBuilder.build({ goal: updated, timeZone, today });
  }

  private async archiveSuperseded({
    existing,
    now,
    timeZone,
    today,
    tx,
    userId,
  }: {
    existing: ReadingGoalWithList;
    now: Date;
    timeZone: string;
    today: Date;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    const view = await this.viewBuilder.build({ client: tx, goal: existing, timeZone, today });
    if (view.status === "active") {
      throw new ConflictError(READING_GOAL_MESSAGE.activeGoalExists);
    }
    const archived = await this.readingGoalsRepository.archive(
      { archivedAt: now, goalId: existing.id, userId },
      tx,
    );
    if (archived === 0) {
      throw new ConflictError(READING_GOAL_MESSAGE.activeGoalExists);
    }
    const archivedGoal = { ...existing, archivedAt: now };
    const changes = await this.snapshotService.resync({ goal: archivedGoal, timeZone, tx });
    await this.activityRecorder.recordArchive({ changes, goal: archivedGoal, timeZone, today, tx });
  }

  private async assertNotReactivated({
    goal,
    guardedStatus,
    timeZone,
    today,
    tx,
  }: {
    goal: ReadingGoalWithList;
    guardedStatus: Nullable<ReadingGoalStatus>;
    timeZone: string;
    today: Date;
    tx: Prisma.TransactionClient;
  }): Promise<void> {
    if (guardedStatus === null || guardedStatus === "active") {
      return;
    }
    const next = await this.viewBuilder.build({ client: tx, goal, timeZone, today });
    if (next.status === "active") {
      throw new ConflictError(READING_GOAL_MESSAGE.sourceListInactive, {
        code: READING_GOAL_ERROR_CODES.sourceListInactive,
        details: { goalId: goal.id },
      });
    }
  }

  private async createGoal({
    data,
    listId,
    tx,
    userId,
  }: {
    data: { deadline: Date; name: null | string; targetCount: number };
    listId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<ReadingGoalWithList> {
    try {
      return await this.readingGoalsRepository.create({ data, listId, userId }, tx);
    } catch (error) {
      if (isUniqueConstraintErrorOn(error, ACTIVE_LIST_GOAL_INDEX)) {
        throw new ConflictError(READING_GOAL_MESSAGE.activeGoalExists);
      }
      throw error;
    }
  }

  private async findOwnedOrThrow(
    { goalId, userId }: GoalCommand,
    client?: Prisma.TransactionClient,
  ): Promise<ReadingGoalWithList> {
    const goal = await this.readingGoalsRepository.findOwnedById({ goalId, userId }, client);
    if (goal === null) {
      throw new NotFoundError(READING_GOAL_MESSAGE.notFound);
    }
    return goal;
  }

  private async lockActiveSourceList({
    listId,
    tx,
    userId,
  }: {
    listId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    await this.readingGoalsRepository.acquireSourceListLock({ listId }, tx);
    const activeListId = await this.readingGoalsRepository.findOwnedActiveSourceListId(
      { listId, userId },
      tx,
    );
    if (activeListId === null) {
      throw new NotFoundError(READING_GOAL_MESSAGE.sourceListNotFound);
    }
  }

  private async lockSourceAndReread({
    goal,
    tx,
    userId,
  }: {
    goal: ReadingGoalWithList;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<ReadingGoalWithList> {
    if (goal.listId !== null) {
      await this.readingGoalsRepository.acquireSourceListLock({ listId: goal.listId }, tx);
    }
    await this.snapshotService.lockQualifications({ goalId: goal.id, listId: null, tx, userId });
    const current = await this.findOwnedOrThrow({ goalId: goal.id, userId }, tx);
    assertNotArchived(current);
    return current;
  }

  private async statusGuardedByInactiveSource({
    goal,
    input,
    timeZone,
    today,
    tx,
  }: {
    goal: ReadingGoalWithList;
    input: UpdateReadingGoalInput;
    timeZone: string;
    today: Date;
    tx: Prisma.TransactionClient;
  }): Promise<Nullable<ReadingGoalStatus>> {
    const changesStatusInputs = input.deadline !== undefined || input.targetCount !== undefined;
    if (!changesStatusInputs || !isReadingGoalSourceListInactive(goal)) {
      return null;
    }
    const view = await this.viewBuilder.build({ client: tx, goal, timeZone, today });
    return view.status;
  }
}

function assertNotArchived(goal: ReadingGoalWithList): void {
  if (goal.archivedAt !== null) {
    throw new BadRequestError(READING_GOAL_MESSAGE.archivedIsReadOnly);
  }
}

function deadlineChanged({
  goal,
  previous,
}: {
  goal: ReadingGoalWithList;
  previous: ReadingGoalWithList;
}): boolean {
  return !isEqual(previous.deadline, goal.deadline);
}
