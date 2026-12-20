import type { Nullable, ReadingGoalDetail, ReadingGoalView } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { ReadingGoalWithList } from "../infrastructure/reading-goals.repository.js";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { ListsService } from "../../lists/index.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { buildReadingGoalCheckpoints } from "../domain/reading-goal-checkpoints.js";
import { isReadingGoalSourceListActive } from "../domain/reading-goal-source-list.js";
import { READING_GOAL_LIMITS, READING_GOAL_MESSAGE } from "../domain/reading-goal.constants.js";
import { ReadingGoalsRepository } from "../infrastructure/reading-goals.repository.js";
import { ReadingGoalActivityService } from "./reading-goal-activity.service.js";
import { ReadingGoalBooksService } from "./reading-goal-books.service.js";
import { toReadingGoalCalculationGoal } from "./reading-goal-calendar.js";
import { ReadingGoalViewBuilder } from "./reading-goal-view.builder.js";

@Injectable()
export class ReadingGoalDetailAssembler {
  constructor(
    private readonly readingGoalsRepository: ReadingGoalsRepository,
    private readonly listsService: ListsService,
    private readonly viewBuilder: ReadingGoalViewBuilder,
    private readonly goalBooksService: ReadingGoalBooksService,
    private readonly goalActivityService: ReadingGoalActivityService,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async findActiveByList({
    listId,
    userId,
  }: {
    listId: string;
    userId: string;
  }): Promise<Nullable<ReadingGoalView>> {
    await this.listsService.assertOwned({ listId, userId });
    const goal = await this.readingGoalsRepository.findActiveByListId({ listId, userId });
    if (goal === null) {
      return null;
    }
    const { timeZone, today } = await this.userSettingsContextService.calendar({
      now: new Date(),
      userId,
    });
    return this.viewBuilder.build({ goal, timeZone, today });
  }

  async findDetail({
    goalId,
    userId,
  }: {
    goalId: string;
    userId: string;
  }): Promise<ReadingGoalDetail> {
    const goal = await this.readingGoalsRepository.findOwnedById({ goalId, userId });
    if (goal === null) {
      throw new NotFoundError(READING_GOAL_MESSAGE.notFound);
    }

    const [preview, activityPreview, listBookCount, { timeZone, today }] = await Promise.all([
      this.goalBooksService.preview({ goalId, limit: READING_GOAL_LIMITS.detailBooksPreview }),
      this.goalActivityService.preview({ goalId, limit: READING_GOAL_LIMITS.activityPreview }),
      this.countListBooks(goal),
      this.userSettingsContextService.calendar({ now: new Date(), userId }),
    ]);
    const { archivedDay, createdDay } = toReadingGoalCalculationGoal({ goal, timeZone });

    return {
      ...this.viewBuilder.buildListItemFrom({
        goal,
        snapshotBooks: preview.snapshotBooks,
        timeZone,
        today,
      }),
      activityPreview,
      checkpoints: buildReadingGoalCheckpoints({
        archivedDay,
        books: preview.snapshotBooks.map((book) => ({
          bookId: book.bookId,
          finishedAt: book.qualifiedFinishedAt,
        })),
        deadline: goal.deadline,
        goalStartDate: createdDay,
        targetCount: goal.targetCount,
        today,
      }),
      countedBooks: preview.countedBooks,
      listBookCount,
      remainingBooks: preview.remainingBooks,
      snapshotBookCount: preview.snapshotBookCount,
    };
  }

  private countListBooks(goal: ReadingGoalWithList): Promise<Nullable<number>> {
    if (goal.listId === null || !isReadingGoalSourceListActive(goal)) {
      return Promise.resolve(null);
    }
    return this.listsService.countActiveBooks({ listId: goal.listId });
  }
}
