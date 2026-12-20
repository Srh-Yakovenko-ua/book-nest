import type { ListDeletionRetainedGoals, Nullable, ReadingGoalStatus } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReadingGoalWithList } from "../infrastructure/reading-goals.repository.js";

import { createLogger } from "../../../core/logger.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { ReadingGoalsRepository } from "../infrastructure/reading-goals.repository.js";
import { ReadingGoalViewBuilder } from "./reading-goal-view.builder.js";

export type ListGoalEligibility =
  | { activeGoalId: string; kind: "blocked"; retainedGoals: ListDeletionRetainedGoals }
  | { kind: "eligible"; retainedGoals: ListDeletionRetainedGoals }
  | { kind: "unavailable" };

type GoalStatusEntry = {
  goalId: string;
  status: ReadingGoalStatus;
};

type ListDeletionQuery = {
  client?: Prisma.TransactionClient;
  listId: string;
  now: Date;
  userId: string;
};

const log = createLogger("reading-goals.list-eligibility");

@Injectable()
export class ReadingGoalListEligibilityService {
  constructor(
    private readonly readingGoalsRepository: ReadingGoalsRepository,
    private readonly viewBuilder: ReadingGoalViewBuilder,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async evaluateListDeletion({
    client,
    listId,
    now,
    userId,
  }: ListDeletionQuery): Promise<ListGoalEligibility> {
    const goals = await this.readingGoalsRepository.findByListId({ listId, userId }, client);
    const statuses = await this.computeStatuses({ client, goals, listId, now, userId });
    if (statuses === null) {
      return { kind: "unavailable" };
    }
    return summarizeListGoals(statuses);
  }

  private async computeStatuses({
    client,
    goals,
    listId,
    now,
    userId,
  }: ListDeletionQuery & { goals: ReadingGoalWithList[] }): Promise<Nullable<GoalStatusEntry[]>> {
    if (goals.length === 0) {
      return [];
    }
    try {
      const { timeZone, today } = await this.userSettingsContextService.calendar({
        client,
        now,
        userId,
      });
      const entries = await this.viewBuilder.calculateAll({ client, goals, timeZone, today });
      return entries.map((entry) => ({
        goalId: entry.goal.id,
        status: entry.calculation.progress.status,
      }));
    } catch (error) {
      if (!(error instanceof RangeError)) {
        throw error;
      }
      log.warn({ err: error, listId }, "reading goal status unavailable for list deletion");
      return null;
    }
  }
}

function summarizeListGoals(entries: GoalStatusEntry[]): ListGoalEligibility {
  const countByStatus = (status: ReadingGoalStatus): number =>
    entries.filter((entry) => entry.status === status).length;
  const retainedGoals: ListDeletionRetainedGoals = {
    archived: countByStatus("archived"),
    completed: countByStatus("completed"),
    expired: countByStatus("expired"),
  };
  const activeGoal = entries.find((entry) => entry.status === "active");
  if (activeGoal === undefined) {
    return { kind: "eligible", retainedGoals };
  }
  return { activeGoalId: activeGoal.goalId, kind: "blocked", retainedGoals };
}
