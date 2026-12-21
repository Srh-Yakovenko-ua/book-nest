import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { addDaysToIsoDate, parseIsoDate, toIsoDate } from "../../../core/iso-date.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { insertFinishedReadingCycle } from "../../../test/reading-cycles.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { registerReaderInTimezone } from "../../../test/user-timezone.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { ReadingGoalSyncService } from "../application/reading-goal-sync.service.js";
import { ReadingGoalBooksRepository } from "../infrastructure/reading-goal-books.repository.js";
import { ReadingGoalsModule } from "../reading-goals.module.js";

const TODAY = toIsoDate(new Date());
const NEXT_MONTH = addDaysToIsoDate(TODAY, 30);

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let goalBooksRepository: ReadingGoalBooksRepository;
let syncService: ReadingGoalSyncService;
let reader: AuthenticatedUser;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, ListsModule, ReadingGoalsModule]);
  app = context.app;
  prisma = app.get(PrismaService);
  goalBooksRepository = app.get(ReadingGoalBooksRepository);
  syncService = app.get(ReadingGoalSyncService);
});

beforeEach(async () => {
  context.reset();
  reader = await registerReaderInTimezone({ context, timezone: "UTC" });
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function createGoal(listId: string): Promise<request.Response> {
  const response = await request(app.getHttpServer())
    .post(`/api/lists/${listId}/goal`)
    .set("Authorization", `Bearer ${reader.accessToken}`)
    .send({ deadline: NEXT_MONTH, name: "Winter goal", targetCount: 1 });
  return response;
}

async function seedList(): Promise<{ bookId: string; listId: string }> {
  const { userId } = reader;
  const list = await prisma.bookList.create({
    data: { description: null, name: "Winter reads", normalizedName: "winter reads", userId },
  });
  const book = await prisma.book.create({
    data: { firstAuthorName: "", genres: [], readingStatus: "reading", title: "Dune", userId },
  });
  await prisma.bookListItem.create({ data: { bookId: book.id, listId: list.id, position: 0 } });
  return { bookId: book.id, listId: list.id };
}

function syncBook(bookId: string): Promise<void> {
  return app
    .get(TransactionRunner)
    .run((client) => syncService.syncBooks({ bookIds: [bookId], client, userId: reader.userId }));
}

describe("a goal created while one of its books is being finished", () => {
  it("counts the finish that commits while the goal waits to seed its snapshot", async () => {
    const { bookId, listId } = await seedList();

    const pending = await prisma.$transaction(async (tx) => {
      await goalBooksRepository.acquireQualificationLock({ userId: reader.userId }, tx);
      const response = createGoal(listId);
      await waitForLockWaiter(prisma);
      await tx.bookReadingCycle.create({
        data: {
          bookId,
          finishedAt: parseIsoDate(TODAY),
          state: "finished",
          userId: reader.userId,
        },
      });
      return { response };
    }, LOCK_HOLDER_TRANSACTION);

    const created = await pending.response;
    expect(created.status).toBe(HttpStatus.CREATED);
    expect(created.body).toMatchObject({ completedCount: 1, status: "completed" });
    const completions = await prisma.readingGoalActivity.count({
      where: { goalId: created.body.id, type: "goal_completed" },
    });
    expect(completions).toBe(1);
  });

  it("syncs a book into the goal whose snapshot commits while the sync waits", async () => {
    const { bookId, listId } = await seedList();
    const created = await createGoal(listId);
    const goalId: string = created.body.id;
    await prisma.readingGoalBook.deleteMany({ where: { goalId } });
    await insertFinishedReadingCycle(prisma, {
      bookId,
      finishedIsoDate: TODAY,
      userId: reader.userId,
    });

    const pending = await prisma.$transaction(async (tx) => {
      await goalBooksRepository.acquireQualificationLock({ userId: reader.userId }, tx);
      const synced = syncBook(bookId);
      await waitForLockWaiter(prisma);
      await tx.readingGoalBook.create({ data: { bookId, goalId, position: 0 } });
      return { synced };
    }, LOCK_HOLDER_TRANSACTION);
    await pending.synced;

    const entry = await prisma.readingGoalBook.findUniqueOrThrow({
      where: { goalId_bookId: { bookId, goalId } },
    });
    expect(entry.qualifiedFinishedAt).toEqual(parseIsoDate(TODAY));
  });

  it("records one completion when the same finish is synced twice at once", async () => {
    const { bookId, listId } = await seedList();
    const created = await createGoal(listId);
    await insertFinishedReadingCycle(prisma, {
      bookId,
      finishedIsoDate: TODAY,
      userId: reader.userId,
    });

    await Promise.all([syncBook(bookId), syncBook(bookId)]);

    const activities = await prisma.readingGoalActivity.findMany({
      orderBy: { type: "asc" },
      select: { type: true },
      where: { goalId: created.body.id, type: { in: ["book_counted", "goal_completed"] } },
    });
    expect(activities).toEqual([{ type: "book_counted" }, { type: "goal_completed" }]);
  });
});
