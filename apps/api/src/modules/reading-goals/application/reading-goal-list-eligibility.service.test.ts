import type { ReadingGoalStatus } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { UserSettingsContextService } from "../../profile/index.js";
import type { ReadingGoalsRepository } from "../infrastructure/reading-goals.repository.js";
import type { ReadingGoalViewBuilder } from "./reading-goal-view.builder.js";

import { fakeOf } from "../../../test/fake.js";
import { ReadingGoalListEligibilityService } from "./reading-goal-list-eligibility.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const LIST_ID = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-08-10T12:00:00.000Z");
const TX = fakeOf<Prisma.TransactionClient>({});

function buildService(statuses: { goalId: string; status: ReadingGoalStatus }[]) {
  const repository = {
    findByListId: vi
      .fn()
      .mockResolvedValue(statuses.map(({ goalId }) => ({ id: goalId, listId: LIST_ID }))),
  };
  const viewBuilder = {
    calculateAll: vi.fn().mockResolvedValue(
      statuses.map(({ goalId, status }) => ({
        calculation: { progress: { status } },
        goal: { id: goalId },
      })),
    ),
  };
  const calendar = {
    calendar: vi.fn().mockResolvedValue({
      timeZone: "Europe/Kyiv",
      today: new Date("2026-08-10T00:00:00.000Z"),
    }),
  };

  const service = new ReadingGoalListEligibilityService(
    fakeOf<ReadingGoalsRepository>(repository),
    fakeOf<ReadingGoalViewBuilder>(viewBuilder),
    fakeOf<UserSettingsContextService>(calendar),
  );

  return { calendar, repository, service, viewBuilder };
}

function evaluate(service: ReadingGoalListEligibilityService) {
  return service.evaluateListDeletion({ client: TX, listId: LIST_ID, now: NOW, userId: USER_ID });
}

describe("ReadingGoalListEligibilityService.evaluateListDeletion", () => {
  it("reports a list without goals as eligible with nothing retained", async () => {
    const { service } = buildService([]);

    await expect(evaluate(service)).resolves.toEqual({
      kind: "eligible",
      retainedGoals: { archived: 0, completed: 0, expired: 0 },
    });
  });

  it("skips the calendar lookup for a list without goals", async () => {
    const { calendar, service } = buildService([]);

    await evaluate(service);

    expect(calendar.calendar).not.toHaveBeenCalled();
  });

  it("reports a list whose goals are all finished as eligible with each status counted", async () => {
    const { service } = buildService([
      { goalId: "goal-archived", status: "archived" },
      { goalId: "goal-completed", status: "completed" },
      { goalId: "goal-expired-one", status: "expired" },
      { goalId: "goal-expired-two", status: "expired" },
    ]);

    await expect(evaluate(service)).resolves.toEqual({
      kind: "eligible",
      retainedGoals: { archived: 1, completed: 1, expired: 2 },
    });
  });

  it("blocks the deletion and names the active goal next to the retained counts", async () => {
    const { service } = buildService([
      { goalId: "goal-archived", status: "archived" },
      { goalId: "goal-active", status: "active" },
    ]);

    await expect(evaluate(service)).resolves.toEqual({
      activeGoalId: "goal-active",
      kind: "blocked",
      retainedGoals: { archived: 1, completed: 0, expired: 0 },
    });
  });

  it("reads goals, calendar and statuses through the caller's transaction", async () => {
    const { calendar, repository, service, viewBuilder } = buildService([
      { goalId: "goal-expired", status: "expired" },
    ]);

    await evaluate(service);

    expect(repository.findByListId).toHaveBeenCalledWith({ listId: LIST_ID, userId: USER_ID }, TX);
    expect(calendar.calendar).toHaveBeenCalledWith({ client: TX, now: NOW, userId: USER_ID });
    expect(viewBuilder.calculateAll).toHaveBeenCalledWith(expect.objectContaining({ client: TX }));
  });

  it("reports the status as unavailable when the reader's timezone cannot be resolved", async () => {
    const { calendar, service } = buildService([{ goalId: "goal-active", status: "active" }]);
    calendar.calendar.mockRejectedValue(new RangeError("Invalid time zone specified"));

    await expect(evaluate(service)).resolves.toEqual({ kind: "unavailable" });
  });

  it("reports the status as unavailable when the calculation hits an invalid date range", async () => {
    const { service, viewBuilder } = buildService([{ goalId: "goal-active", status: "active" }]);
    viewBuilder.calculateAll.mockRejectedValue(new RangeError("Invalid time value"));

    await expect(evaluate(service)).resolves.toEqual({ kind: "unavailable" });
  });

  it("rethrows any failure that is not a range error", async () => {
    const { service, viewBuilder } = buildService([{ goalId: "goal-active", status: "active" }]);
    const failure = new Error("connection reset");
    viewBuilder.calculateAll.mockRejectedValue(failure);

    await expect(evaluate(service)).rejects.toBe(failure);
  });
});
