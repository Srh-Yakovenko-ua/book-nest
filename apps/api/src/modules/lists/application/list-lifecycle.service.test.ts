import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type {
  ListGoalEligibility,
  ReadingGoalListEligibilityService,
} from "../../reading-goals/eligibility.js";
import type { ListsRepository } from "../infrastructure/lists.repository.js";
import type { ListPurgeScheduler } from "./list-purge.scheduler.js";
import type { ListsService } from "./lists.service.js";

import { ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { fakeOf } from "../../../test/fake.js";
import { ListLifecycleService } from "./list-lifecycle.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const LIST_ID = "22222222-2222-4222-8222-222222222222";
const GOAL_ID = "33333333-3333-4333-8333-333333333333";
const TX = fakeOf<Prisma.TransactionClient>({});

const NOTHING_RETAINED = { archived: 0, completed: 0, expired: 0 };

function buildService(
  eligibility: ListGoalEligibility = { kind: "eligible", retainedGoals: NOTHING_RETAINED },
) {
  const listsRepository = {
    acquireMembershipLock: vi.fn().mockResolvedValue(undefined),
    findForPurge: vi.fn().mockResolvedValue({ deletedAt: new Date("2026-07-01T10:00:00.000Z") }),
    findOwnedById: vi.fn().mockResolvedValue({ id: LIST_ID }),
    hardDeleteIfTrashed: vi.fn().mockResolvedValue(1),
    markGoalSourcesPurged: vi.fn().mockResolvedValue(1),
    softDelete: vi.fn().mockResolvedValue(1),
  };
  const purgeScheduler = { schedule: vi.fn().mockResolvedValue(undefined) };
  const transactionRunner = {
    run: <T>(handler: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => handler(TX),
  };
  const goalEligibilityService = {
    evaluateListDeletion: vi.fn().mockResolvedValue(eligibility),
  };

  const service = new ListLifecycleService(
    fakeOf<ListsRepository>(listsRepository),
    fakeOf<ListsService>({}),
    fakeOf<ListPurgeScheduler>(purgeScheduler),
    fakeOf<TransactionRunner>(transactionRunner),
    fakeOf<ReadingGoalListEligibilityService>(goalEligibilityService),
  );

  return { goalEligibilityService, listsRepository, purgeScheduler, service };
}

function callOrder(mock: { mock: { invocationCallOrder: number[] } }): number {
  return mock.mock.invocationCallOrder.at(0) ?? 0;
}

async function rejectionOf(operation: () => Promise<unknown>): Promise<unknown> {
  try {
    await operation();
  } catch (error) {
    return error;
  }
  throw new Error("expected the operation to reject");
}

describe("ListLifecycleService.softDelete", () => {
  it("locks the list, re-reads it, checks the goals and only then trashes it", async () => {
    const { goalEligibilityService, listsRepository, service } = buildService();

    await service.softDelete({ listId: LIST_ID, userId: USER_ID });

    const lock = callOrder(listsRepository.acquireMembershipLock);
    const reread = callOrder(listsRepository.findOwnedById);
    const eligibility = callOrder(goalEligibilityService.evaluateListDeletion);
    const trash = callOrder(listsRepository.softDelete);
    expect(lock).toBeGreaterThan(0);
    expect(lock).toBeLessThan(reread);
    expect(reread).toBeLessThan(eligibility);
    expect(eligibility).toBeLessThan(trash);
  });

  it("takes the lock and re-reads the list inside the transaction", async () => {
    const { listsRepository, service } = buildService();

    await service.softDelete({ listId: LIST_ID, userId: USER_ID });

    expect(listsRepository.acquireMembershipLock).toHaveBeenCalledWith({ listId: LIST_ID }, TX);
    expect(listsRepository.findOwnedById).toHaveBeenCalledWith(
      { id: LIST_ID, userId: USER_ID },
      TX,
    );
  });

  it("checks the goals on the transaction at the instant it stamps as deletedAt", async () => {
    const { goalEligibilityService, service } = buildService();

    const result = await service.softDelete({ listId: LIST_ID, userId: USER_ID });

    expect(goalEligibilityService.evaluateListDeletion).toHaveBeenCalledWith({
      client: TX,
      listId: LIST_ID,
      now: new Date(result.deletedAt),
      userId: USER_ID,
    });
  });

  it("schedules the purge once an eligible list is trashed", async () => {
    const { purgeScheduler, service } = buildService();

    await service.softDelete({ listId: LIST_ID, userId: USER_ID });

    expect(purgeScheduler.schedule).toHaveBeenCalledWith({ listId: LIST_ID, userId: USER_ID });
  });

  it("refuses a list with an active goal with a conflict naming that goal", async () => {
    const { service } = buildService({
      activeGoalId: GOAL_ID,
      kind: "blocked",
      retainedGoals: NOTHING_RETAINED,
    });

    const error = await rejectionOf(() => service.softDelete({ listId: LIST_ID, userId: USER_ID }));

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({
      code: "list_delete_active_goal",
      details: { goalId: GOAL_ID },
    });
  });

  it("neither trashes nor schedules a list with an active goal", async () => {
    const { listsRepository, purgeScheduler, service } = buildService({
      activeGoalId: GOAL_ID,
      kind: "blocked",
      retainedGoals: NOTHING_RETAINED,
    });

    await rejectionOf(() => service.softDelete({ listId: LIST_ID, userId: USER_ID }));

    expect(listsRepository.softDelete).not.toHaveBeenCalled();
    expect(purgeScheduler.schedule).not.toHaveBeenCalled();
  });

  it("refuses with a conflict when the goal statuses could not be computed", async () => {
    const { listsRepository, service } = buildService({ kind: "unavailable" });

    const error = await rejectionOf(() => service.softDelete({ listId: LIST_ID, userId: USER_ID }));

    expect(error).toMatchObject({ code: "list_delete_goal_status_unavailable" });
    expect(listsRepository.softDelete).not.toHaveBeenCalled();
  });

  it("reports a list gone by the locked re-read as not found without checking goals", async () => {
    const { goalEligibilityService, listsRepository, service } = buildService();
    listsRepository.findOwnedById.mockResolvedValue(null);

    const error = await rejectionOf(() => service.softDelete({ listId: LIST_ID, userId: USER_ID }));

    expect(error).toBeInstanceOf(NotFoundError);
    expect(goalEligibilityService.evaluateListDeletion).not.toHaveBeenCalled();
  });

  it("schedules no purge when the trash update touched no row", async () => {
    const { listsRepository, purgeScheduler, service } = buildService();
    listsRepository.softDelete.mockResolvedValue(0);

    const error = await rejectionOf(() => service.softDelete({ listId: LIST_ID, userId: USER_ID }));

    expect(error).toBeInstanceOf(NotFoundError);
    expect(purgeScheduler.schedule).not.toHaveBeenCalled();
  });
});

describe("ListLifecycleService.previewDeletion", () => {
  it("reports a foreign or trashed list as not found", async () => {
    const { listsRepository, service } = buildService();
    listsRepository.findOwnedById.mockResolvedValue(null);

    await expect(
      service.previewDeletion({ listId: LIST_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("reports unavailable goal statuses with their error code", async () => {
    const { service } = buildService({ kind: "unavailable" });

    await expect(service.previewDeletion({ listId: LIST_ID, userId: USER_ID })).resolves.toEqual({
      code: "list_delete_goal_status_unavailable",
      eligibility: "unavailable",
      listId: LIST_ID,
    });
  });
});

describe("ListLifecycleService.purge", () => {
  it("stamps the goals of the list before hard deleting it", async () => {
    const { listsRepository, service } = buildService();

    await service.purge({ listId: LIST_ID, userId: USER_ID });

    expect(listsRepository.markGoalSourcesPurged).toHaveBeenCalledWith(
      expect.objectContaining({ listId: LIST_ID, userId: USER_ID }),
      TX,
    );
    expect(callOrder(listsRepository.markGoalSourcesPurged)).toBeLessThan(
      callOrder(listsRepository.hardDeleteIfTrashed),
    );
  });

  it("stamps the goals with the same instant the hard delete compares against", async () => {
    const { listsRepository, service } = buildService();

    await service.purge({ listId: LIST_ID, userId: USER_ID });

    const stampedAt = listsRepository.markGoalSourcesPurged.mock.calls.at(0)?.at(0);
    const deletedAt = listsRepository.hardDeleteIfTrashed.mock.calls.at(0)?.at(0);
    expect(stampedAt).toEqual(deletedAt);
  });

  it("leaves the goals of a list that is no longer in the trash untouched", async () => {
    const { listsRepository, service } = buildService();
    listsRepository.findForPurge.mockResolvedValue({ deletedAt: null });

    await service.purge({ listId: LIST_ID, userId: USER_ID });

    expect(listsRepository.markGoalSourcesPurged).not.toHaveBeenCalled();
    expect(listsRepository.hardDeleteIfTrashed).not.toHaveBeenCalled();
  });
});
