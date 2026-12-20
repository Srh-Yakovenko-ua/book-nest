import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { subDays } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";
import type { ListLifecycleService } from "../application/list-lifecycle.service.js";
import type { ListPurgeReconciler } from "../application/list-purge.reconciler.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { addDaysToIsoDate, parseIsoDate, toIsoDate } from "../../../core/iso-date.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { registerReaderInTimezone } from "../../../test/user-timezone.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { ReadingGoalsModule } from "../../reading-goals/reading-goals.module.js";
import { LIST_PURGE_QUEUE_NAME } from "../domain/list-purge.js";
import { ListsModule } from "../lists.module.js";

const addCalls: { data: unknown; opts: unknown }[] = [];
const removeCalls: string[] = [];

const queueStub = {
  add: (_name: string, data: unknown, opts: unknown): Promise<void> => {
    addCalls.push({ data, opts });
    return Promise.resolve();
  },
  remove: (jobId: string): Promise<void> => {
    removeCalls.push(jobId);
    return Promise.resolve();
  },
};

const KIRITIMATI_MORNING = Object.freeze({
  instant: new Date("2026-01-10T20:00:00.000Z"),
  localToday: "2026-01-11",
  timezone: "Pacific/Kiritimati",
  utcToday: "2026-01-10",
});

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let lifecycleService: ListLifecycleService;
let reconciler: ListPurgeReconciler;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, ListsModule, BooksModule, ReadingGoalsModule],
    [{ provide: getQueueToken(LIST_PURGE_QUEUE_NAME), useValue: queueStub }],
  );
  app = context.app;
  prisma = app.get(PrismaService);
  const lifecycleModule = await import("../application/list-lifecycle.service.js");
  const reconcilerModule = await import("../application/list-purge.reconciler.js");
  lifecycleService = app.get(lifecycleModule.ListLifecycleService);
  reconciler = app.get(reconcilerModule.ListPurgeReconciler);
});

beforeEach(() => {
  context.reset();
  addCalls.length = 0;
  removeCalls.length = 0;
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function archiveGoal(token: string, goalId: string): Promise<void> {
  await authed("post", `/api/goals/${goalId}/archive`, token).expect(HttpStatus.OK);
}

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function backdateDeletion(listId: string, days: number): Promise<void> {
  await prisma.bookList.update({
    data: TRASH_RETENTION.stamp(subDays(new Date(), days)),
    where: { id: listId },
  });
}

async function createGoal(token: string, listId: string): Promise<string> {
  const goal = await authed("post", `/api/lists/${listId}/goal`, token).send({
    deadline: addDaysToIsoDate(toIsoDate(new Date()), 30),
    name: "Autumn goal",
    targetCount: 1,
  });
  expect(goal.status).toBe(HttpStatus.CREATED);
  return goal.body.id;
}

async function createListWithArchivedGoal(
  token: string,
  name: string,
): Promise<{ bookId: string; goalId: string; listId: string }> {
  const { bookId, listId } = await createListWithBook(token, name);
  const goalId = await createGoal(token, listId);
  await archiveGoal(token, goalId);
  return { bookId, goalId, listId };
}

async function createListWithBook(
  token: string,
  name: string,
): Promise<{ bookId: string; listId: string }> {
  const list = await authed("post", "/api/lists", token).send({ name });
  expect(list.status).toBe(HttpStatus.CREATED);
  const book = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    listIds: [list.body.id],
    ownershipStatus: "owned",
    title: `${name} pick`,
  });
  expect(book.status).toBe(HttpStatus.CREATED);
  return { bookId: book.body.id, listId: list.body.id };
}

async function moveGoalDeadline(goalId: string, isoDate: string): Promise<void> {
  await prisma.readingGoal.update({
    data: { deadline: parseIsoDate(isoDate) },
    where: { id: goalId },
  });
}

async function purgeNow(listId: string, userId: string): Promise<void> {
  await backdateDeletion(listId, TRASH_RETENTION.days + 1);
  await lifecycleService.purge({ listId, userId });
}

function threeDaysAgo(): string {
  return addDaysToIsoDate(toIsoDate(new Date()), -3);
}

describe("DELETE /api/lists/:listId", () => {
  it("moves the list to the trash, keeps its memberships and schedules a purge", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Autumn");

    const res = await authed("delete", `/api/lists/${listId}`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.listId).toBe(listId);
    expect(new Date(res.body.purgeAt)).toEqual(
      TRASH_RETENTION.stamp(new Date(res.body.deletedAt)).purgeAt,
    );
    expect(await prisma.bookListItem.count({ where: { listId } })).toBe(1);
    expect(addCalls[0]).toMatchObject({
      data: { listId },
      opts: { delay: TRASH_RETENTION.purgeDelayMs, jobId: listId },
    });
  });

  it("drops the list from the book it contained", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Hidden");

    const before = await authed("get", `/api/books/${bookId}`, accessToken);
    expect(before.body.lists).toHaveLength(1);

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const after = await authed("get", `/api/books/${bookId}`, accessToken);
    expect(after.body.lists).toEqual([]);

    const detail = await authed("get", `/api/lists/${listId}`, accessToken);
    expect(detail.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("frees the list name so the same title can be used again", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Reusable");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const recreated = await authed("post", "/api/lists", accessToken).send({ name: "Reusable" });

    expect(recreated.status).toBe(HttpStatus.CREATED);
    expect(recreated.body.id).not.toBe(listId);
  });
});

describe("GET /api/lists/trash", () => {
  it("lists trashed lists with their book count", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Trashed");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("get", "/api/lists/trash", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totalCount).toBe(1);
    expect(res.body.items[0]).toMatchObject({ bookCount: 1, id: listId, name: "Trashed" });
  });

  it("never leaks another user trash", async () => {
    const owner = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(owner.accessToken, "Private");
    await authed("delete", `/api/lists/${listId}`, owner.accessToken).expect(HttpStatus.OK);

    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await authed("get", "/api/lists/trash", stranger.accessToken);

    expect(res.body.totalCount).toBe(0);
  });
});

describe("POST /api/lists/:listId/restore", () => {
  it("brings the list back with its books still in it", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Back");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);
    removeCalls.length = 0;

    const res = await authed("post", `/api/lists/${listId}/restore`, accessToken);

    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body).toMatchObject({ bookCount: 1, id: listId, name: "Back" });
    expect(removeCalls).toEqual([listId]);

    const book = await authed("get", `/api/books/${bookId}`, accessToken);
    expect(book.body.lists).toHaveLength(1);
    expect(await prisma.bookList.count({ where: { deletedAt: null, userId } })).toBe(1);
  });

  it("returns 404 for a list that is not in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Active");

    const res = await authed("post", `/api/lists/${listId}/restore`, accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("list purge", () => {
  it("deletes the list and its memberships once the window elapses", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Doomed");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);
    await backdateDeletion(listId, TRASH_RETENTION.days + 1);

    await lifecycleService.purge({ listId, userId });

    expect(await prisma.bookList.findUnique({ where: { id: listId } })).toBeNull();
    expect(await prisma.bookListItem.count({ where: { listId } })).toBe(0);
    expect(await prisma.book.findUnique({ where: { id: bookId } })).not.toBeNull();
  });

  it("keeps a list whose window has not elapsed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Young");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);
    await backdateDeletion(listId, TRASH_RETENTION.days - 1);

    await lifecycleService.purge({ listId, userId });

    expect(await prisma.bookList.findUnique({ where: { id: listId } })).not.toBeNull();
  });

  it("reconciles overdue lists the delayed job never fired for", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const overdue = await createListWithBook(accessToken, "Overdue");
    const fresh = await createListWithBook(accessToken, "Fresh");

    await authed("delete", `/api/lists/${overdue.listId}`, accessToken).expect(HttpStatus.OK);
    await authed("delete", `/api/lists/${fresh.listId}`, accessToken).expect(HttpStatus.OK);
    await backdateDeletion(overdue.listId, TRASH_RETENTION.days + 1);

    await reconciler.sweep();

    expect(await prisma.bookList.findUnique({ where: { id: overdue.listId } })).toBeNull();
    expect(await prisma.bookList.findUnique({ where: { id: fresh.listId } })).not.toBeNull();
  });
});

describe("restoring a list whose name was taken meanwhile", () => {
  it("returns 409 instead of failing on the partial unique index", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Contested");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);
    await authed("post", "/api/lists", accessToken)
      .send({ name: "Contested" })
      .expect(HttpStatus.CREATED);

    const res = await authed("post", `/api/lists/${listId}/restore`, accessToken);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_name_conflict");
  });

  it("returns the same name conflict code for a stamped restore", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Contested");
    const deleted = await authed("delete", `/api/lists/${listId}`, accessToken);
    expect(deleted.status).toBe(HttpStatus.OK);
    await authed("post", "/api/lists", accessToken)
      .send({ name: "Contested" })
      .expect(HttpStatus.CREATED);

    const res = await authed("post", `/api/lists/${listId}/restore`, accessToken).query({
      expectedDeletedAt: deleted.body.deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_name_conflict");
  });
});

describe("deleting a list that carries reading goals", () => {
  it("refuses with 409 and names the active goal", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Guarded");
    const goalId = await createGoal(accessToken, listId);

    const res = await authed("delete", `/api/lists/${listId}`, accessToken);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body).toMatchObject({ code: "list_delete_active_goal", details: { goalId } });
  });

  it("leaves the list live and the active goal open when the deletion is refused", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Still here");
    const goalId = await createGoal(accessToken, listId);

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.CONFLICT);

    const list = await authed("get", `/api/lists/${listId}`, accessToken);
    const goal = await authed("get", `/api/goals/${goalId}`, accessToken);
    expect(list.status).toBe(HttpStatus.OK);
    expect(goal.body).toMatchObject({
      archivedAt: null,
      sourceListState: "active",
      status: "active",
    });
    expect(addCalls).toHaveLength(0);
  });

  it("keeps the link of a non-active goal and reports its list as trashed", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { goalId, listId } = await createListWithArchivedGoal(accessToken, "Shelved");

    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);
    const res = await authed("get", `/api/goals/${goalId}`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toMatchObject({
      list: { id: listId, name: "Shelved" },
      listBookCount: null,
      snapshotBookCount: 1,
      sourceListState: "trashed",
    });
  });

  it("reports the source list active again once the list is restored before the purge", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { goalId, listId } = await createListWithArchivedGoal(accessToken, "Returned");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    await authed("post", `/api/lists/${listId}/restore`, accessToken).expect(HttpStatus.CREATED);
    const res = await authed("get", `/api/goals/${goalId}`, accessToken);

    expect(res.body).toMatchObject({
      list: { id: listId, name: "Returned" },
      listBookCount: 1,
      sourceListState: "active",
    });
  });

  it("keeps the goal with its snapshot count but no list once the list is purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { goalId, listId } = await createListWithArchivedGoal(accessToken, "Purged");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    await purgeNow(listId, userId);
    const res = await authed("get", `/api/goals/${goalId}`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toMatchObject({
      id: goalId,
      list: null,
      listBookCount: null,
      snapshotBookCount: 1,
      sourceListState: "missing",
    });
  });

  it("keeps the snapshot books of a goal whose list was purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { goalId, listId } = await createListWithArchivedGoal(accessToken, "Kept books");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    await purgeNow(listId, userId);
    const res = await authed("get", `/api/goals/${goalId}/books`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.items).toEqual([expect.objectContaining({ title: "Kept books pick" })]);
  });

  it("keeps the activity of a goal whose list was purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { goalId, listId } = await createListWithArchivedGoal(accessToken, "Kept history");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    await purgeNow(listId, userId);
    const res = await authed("get", `/api/goals/${goalId}/activity`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "goal_created" }),
        expect.objectContaining({ type: "goal_archived" }),
      ]),
    );
  });
});

describe("GET /api/lists/:listId/deletion-preview", () => {
  it("reports an eligible list with its retained goals counted by status", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithArchivedGoal(accessToken, "Counted");
    const expiredGoalId = await createGoal(accessToken, listId);
    await moveGoalDeadline(expiredGoalId, threeDaysAgo());

    const res = await authed("get", `/api/lists/${listId}/deletion-preview`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({
      eligibility: "eligible",
      listId,
      retainedGoals: { archived: 1, completed: 0, expired: 1 },
    });
  });

  it("reports a blocked list with the active goal and the error code", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Blocked");
    const goalId = await createGoal(accessToken, listId);

    const res = await authed("get", `/api/lists/${listId}/deletion-preview`, accessToken);

    expect(res.body).toEqual({
      activeGoalId: goalId,
      code: "list_delete_active_goal",
      eligibility: "blocked",
      listId,
      retainedGoals: { archived: 0, completed: 0, expired: 0 },
    });
  });

  it("returns 404 for a list owned by another reader", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(owner.accessToken, "Private");

    const res = await authed("get", `/api/lists/${listId}/deletion-preview`, stranger.accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 for a list already in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Gone");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("get", `/api/lists/${listId}/deletion-preview`, accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("deleting a list for a reader whose day is ahead of UTC", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: KIRITIMATI_MORNING.instant, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts a goal due on the reader's today as active and refuses the deletion", async () => {
    const reader = await registerReaderInTimezone({
      context,
      timezone: KIRITIMATI_MORNING.timezone,
    });
    const { listId } = await createListWithBook(reader.accessToken, "Island");
    const goalId = await createGoal(reader.accessToken, listId);
    await moveGoalDeadline(goalId, KIRITIMATI_MORNING.localToday);

    const res = await authed("delete", `/api/lists/${listId}`, reader.accessToken);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body).toMatchObject({ details: { goalId } });
  });

  it("allows the deletion once the deadline is the reader's yesterday though UTC is still on it", async () => {
    const reader = await registerReaderInTimezone({
      context,
      timezone: KIRITIMATI_MORNING.timezone,
    });
    const { listId } = await createListWithBook(reader.accessToken, "Atoll");
    const goalId = await createGoal(reader.accessToken, listId);
    await moveGoalDeadline(goalId, KIRITIMATI_MORNING.utcToday);

    const res = await authed("delete", `/api/lists/${listId}`, reader.accessToken);

    expect(res.status).toBe(HttpStatus.OK);
  });
});

describe("writing to a list in the trash", () => {
  it("returns 404 when adding a book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Binned add");
    const loose = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: "Ursula K. Le Guin" }],
      ownershipStatus: "owned",
      title: "Loose book",
    });
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("post", `/api/lists/${listId}/books`, accessToken).send({
      bookIds: [loose.body.id],
    });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 when removing books in bulk", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Binned bulk");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("post", `/api/lists/${listId}/books/remove`, accessToken).send({
      bookIds: [bookId],
    });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 when removing a single book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Binned single");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("delete", `/api/lists/${listId}/books/${bookId}`, accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("keeps the membership of a trashed list after a refused removal", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, listId } = await createListWithBook(accessToken, "Binned kept");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    await authed("post", `/api/lists/${listId}/books/remove`, accessToken).send({
      bookIds: [bookId],
    });
    const restored = await authed("post", `/api/lists/${listId}/restore`, accessToken);

    expect(restored.body).toMatchObject({ bookCount: 1, id: listId });
  });

  it("returns 404 when creating a reading goal", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { listId } = await createListWithBook(accessToken, "Binned goal");
    await authed("delete", `/api/lists/${listId}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("post", `/api/lists/${listId}/goal`, accessToken).send({
      deadline: addDaysToIsoDate(toIsoDate(new Date()), 30),
      name: "Too late",
      targetCount: 1,
    });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("a legacy goal detached from its list without a purge stamp", () => {
  async function seedLegacyGoal(token: string): Promise<string> {
    const { listId } = await createListWithBook(token, "Legacy");
    const goalId = await createGoal(token, listId);
    await prisma.readingGoal.update({ data: { listId: null }, where: { id: goalId } });
    return goalId;
  }

  it("reports its source list as unavailable on the goal detail", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const goalId = await seedLegacyGoal(accessToken);

    const res = await authed("get", `/api/goals/${goalId}`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toMatchObject({
      list: null,
      listBookCount: null,
      sourceListState: "unavailable",
    });
  });

  it("still lists the goal in the catalog", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const goalId = await seedLegacyGoal(accessToken);

    const res = await authed("get", "/api/goals", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.items).toEqual([
      expect.objectContaining({ id: goalId, sourceListState: "unavailable" }),
    ]);
  });

  it("still serves the goal overview", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await seedLegacyGoal(accessToken);

    const res = await authed("get", "/api/goals/overview", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
  });
});
