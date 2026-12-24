import type { INestApplication } from "@nestjs/common";

import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../books.module.js";
import { ListMembershipRepository } from "../infrastructure/list-membership.repository.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const EARLIER_TRASH = {
  deletedAt: new Date("2026-03-01T00:00:00.000Z"),
  purgeAt: new Date("2026-03-31T00:00:00.000Z"),
} as const;

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule]);
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(() => {
  context.reset();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

type BulkCall = { body: Record<string, unknown>; method: "patch" | "post"; path: string };

type SeedBookInput = {
  deletedAt?: Date;
  ownershipStatus?: string;
  purgeAt?: Date;
  queuePosition?: number;
  readingStatus?: string;
  title: string;
  userId: string;
};

const SOURCE_LIST_WRITES = [
  { body: { isFavorite: true }, method: "patch", path: "favorite" },
  { body: {}, method: "post", path: "reading-queue" },
  { body: { newLists: [{ name: "Target" }] }, method: "post", path: "lists" },
] satisfies BulkCall[];

function callBulk(accessToken: string, { body, method, path }: BulkCall): request.Test {
  return request(app.getHttpServer())
    [method](`/api/books/bulk/${path}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function preview(accessToken: string, body: Record<string, unknown>): request.Test {
  return callBulk(accessToken, { body, method: "post", path: "status-preview" });
}

function registerStranger(): Promise<AuthenticatedUser> {
  return context.registerVerifyAndLogin({ email: "stranger@example.com", nickname: "stranger" });
}

async function seedBook(data: SeedBookInput): Promise<string> {
  const book = await prisma.book.create({ data, select: { id: true } });
  return book.id;
}

async function seedList(input: {
  bookIds: string[];
  name: string;
  trash?: typeof EARLIER_TRASH;
  userId: string;
}): Promise<string> {
  const list = await prisma.bookList.create({
    data: {
      ...input.trash,
      items: {
        create: input.bookIds.map((bookId, index) => ({ bookId, position: index + 1 })),
      },
      name: input.name,
      normalizedName: input.name.toLowerCase(),
      userId: input.userId,
    },
    select: { id: true },
  });
  return list.id;
}

function unavailable(bookId: string): Record<string, string> {
  return { bookId, outcome: "skipped", reasonCode: "unavailable" };
}

async function writtenState(userId: string): Promise<unknown> {
  const [books, lists] = await Promise.all([
    prisma.book.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        isFavorite: true,
        ownershipStatus: true,
        queuePosition: true,
        readingCycles: { select: { id: true, state: true } },
        readingProgress: true,
        readingStatus: true,
        updatedAt: true,
      },
      where: { userId },
    }),
    prisma.bookList.findMany({ orderBy: { id: "asc" }, select: { name: true }, where: { userId } }),
  ]);
  return { books, lists };
}

describe("bulk writes restricted to a source list", () => {
  it.each(SOURCE_LIST_WRITES)(
    "$path changes the members and reports a non-member as unavailable",
    async (call) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const member = await seedBook({ title: "Member", userId });
      const outsider = await seedBook({ title: "Outsider", userId });
      const sourceListId = await seedList({ bookIds: [member], name: "Source", userId });

      const res = await callBulk(accessToken, {
        ...call,
        body: { ...call.body, bookIds: [outsider, member, MISSING_UUID], sourceListId },
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        affected: 1,
        items: [
          unavailable(outsider),
          { bookId: member, outcome: "succeeded" },
          unavailable(MISSING_UUID),
        ],
      });
      const row = await prisma.book.findUniqueOrThrow({
        select: { isFavorite: true, lists: true, queuePosition: true },
        where: { id: outsider },
      });
      expect(row).toEqual({ isFavorite: false, lists: [], queuePosition: null });
    },
  );

  it.each(SOURCE_LIST_WRITES)(
    "$path writes nothing and stays neutral for a foreign, trashed or missing list",
    async (call) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const stranger = await registerStranger();
      const book = await seedBook({ title: "Mine", userId });
      const foreignListId = await seedList({
        bookIds: [book],
        name: "Foreign",
        userId: stranger.userId,
      });
      const trashedListId = await seedList({
        bookIds: [book],
        name: "Trashed",
        trash: EARLIER_TRASH,
        userId,
      });
      const before = await writtenState(userId);

      for (const sourceListId of [foreignListId, trashedListId, MISSING_UUID]) {
        const res = await callBulk(accessToken, {
          ...call,
          body: { ...call.body, bookIds: [book], sourceListId },
        });

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ affected: 0, items: [unavailable(book)] });
      }
      expect(await writtenState(userId)).toEqual(before);
    },
  );

  it.each(SOURCE_LIST_WRITES)(
    "$path waits for a concurrent removal and then leaves the removed book alone",
    async (call) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const book = await seedBook({ title: "Leaving", userId });
      const sourceListId = await seedList({ bookIds: [book], name: "Source", userId });
      const before = await writtenState(userId);
      const membershipRepository = app.get(ListMembershipRepository);

      const { write } = await prisma.$transaction(async (tx) => {
        await membershipRepository.acquireListLock(tx, { listId: sourceListId });
        const pendingWrite = callBulk(accessToken, {
          ...call,
          body: { ...call.body, bookIds: [book], sourceListId },
        }).then((response) => response);
        await waitForLockWaiter(prisma);
        await membershipRepository.deleteMembership(tx, { bookId: book, listId: sourceListId });
        return { write: pendingWrite };
      }, LOCK_HOLDER_TRANSACTION);

      expect((await write).body).toEqual({ affected: 0, items: [unavailable(book)] });
      expect(await writtenState(userId)).toEqual(before);
    },
  );

  it("still returns 404 for a missing target list when the source holds the book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const book = await seedBook({ title: "Member", userId });
    const sourceListId = await seedList({ bookIds: [book], name: "Source", userId });

    const res = await callBulk(accessToken, {
      body: { bookIds: [book], listIds: [MISSING_UUID], sourceListId },
      method: "post",
      path: "lists",
    });

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/books/bulk/ownership-status with expectedSource", () => {
  it("changes only the books that still have no ownership status", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const untouched = await seedBook({ title: "Untouched", userId });
    const wanted = await seedBook({ ownershipStatus: "want_to_buy", title: "Wanted", userId });
    const owned = await seedBook({ ownershipStatus: "owned", title: "Owned", userId });

    const res = await callBulk(accessToken, {
      body: {
        bookIds: [untouched, wanted, owned],
        expectedSource: "none",
        ownershipStatus: "owned",
      },
      method: "patch",
      path: "ownership-status",
    });

    const sourceChanged = {
      detailCode: "source_changed",
      outcome: "skipped",
      reasonCode: "not_eligible",
    };
    expect(res.body).toEqual({
      affected: 1,
      items: [
        { bookId: untouched, outcome: "succeeded" },
        { bookId: wanted, ...sourceChanged },
        { bookId: owned, ...sourceChanged },
      ],
    });
    const row = await prisma.book.findUniqueOrThrow({ where: { id: wanted } });
    expect(row.ownershipStatus).toBe("want_to_buy");
  });
});

describe("POST /api/books/bulk/status-preview", () => {
  it("returns 401 without an access token", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/books/bulk/status-preview")
      .send({ bookIds: [MISSING_UUID], kind: "reading", target: "reading" });

    expect(res.status).toBe(401);
  });

  it.each([
    { bookIds: [MISSING_UUID, MISSING_UUID], name: "a repeated book" },
    { bookIds: Array.from({ length: 101 }, () => randomUUID()), name: "101 books" },
    { bookIds: [], name: "no books" },
  ])("returns 400 for $name", async ({ bookIds }) => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await preview(accessToken, { bookIds, kind: "reading", target: "reading" });

    expect(res.status).toBe(400);
  });

  it("returns 400 for an ownership target that needs a per-book form", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await preview(accessToken, {
      bookIds: [MISSING_UUID],
      kind: "ownership",
      target: "lent_to_someone",
    });

    expect(res.status).toBe(400);
  });

  it.each([
    { kind: "reading", target: "reading" },
    { kind: "ownership", target: "owned" },
  ])("gives foreign, missing and trashed books the same $kind item", async (change) => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const stranger = await registerStranger();
    const foreign = await seedBook({ title: "Foreign", userId: stranger.userId });
    const trashed = await seedBook({ ...EARLIER_TRASH, title: "Trashed", userId });

    const res = await preview(accessToken, {
      ...change,
      bookIds: [foreign, MISSING_UUID, trashed],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [foreign, MISSING_UUID, trashed].map((bookId) => ({ bookId, status: "unavailable" })),
    });
  });

  it("predicts the reading mutation, names its impacts and writes nothing", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const queued = await seedBook({
      queuePosition: 1,
      readingStatus: "want_to_read",
      title: "Queued",
      userId,
    });
    const rated = await seedBook({ readingStatus: "finished", title: "Rated", userId });
    await prisma.bookReadingProgress.create({ data: { bookId: rated, rating: 8 } });
    const bookIds = [queued, rated];
    const before = await writtenState(userId);

    const finishing = await preview(accessToken, { bookIds, kind: "reading", target: "finished" });
    const resetting = await preview(accessToken, {
      bookIds,
      kind: "reading",
      target: "want_to_read",
    });

    expect(finishing.body).toEqual({
      items: [
        { bookId: queued, impacts: ["cycle", "goals", "progress", "queue"], status: "ready" },
        { bookId: rated, status: "already" },
      ],
    });
    expect(resetting.body).toEqual({
      items: [
        { bookId: queued, status: "already" },
        { bookId: rated, detailCode: "protected_loss", status: "blocked" },
      ],
    });
    expect(await writtenState(userId)).toEqual(before);

    const mutation = await callBulk(accessToken, {
      body: { bookIds, readingStatus: "want_to_read" },
      method: "patch",
      path: "reading-status",
    });
    expect(mutation.body.items).toEqual([
      { bookId: queued, outcome: "skipped", reasonCode: "already_set" },
      {
        bookId: rated,
        detailCode: "protected_loss",
        outcome: "skipped",
        reasonCode: "not_eligible",
      },
    ]);
  });

  it.each(["finished", "dnf", "not_started", "want_to_read"])(
    "blocks only the book whose reading starts after today when the batch goes to %s",
    async (target) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const [current, upcoming] = await Promise.all([
        seedBook({ readingStatus: "reading", title: "Current", userId }),
        seedBook({ readingStatus: "reading", title: "Upcoming", userId }),
      ]);
      await prisma.bookReadingCycle.createMany({
        data: [
          { bookId: current, startedAt: new Date("2026-01-05T00:00:00.000Z") },
          { bookId: upcoming, startedAt: new Date("2999-01-05T00:00:00.000Z") },
        ].map((cycle) => ({ ...cycle, state: "active", userId })),
      });
      const bookIds = [upcoming, current];

      const predicted = await preview(accessToken, { bookIds, kind: "reading", target });
      const mutation = await callBulk(accessToken, {
        body: { bookIds, readingStatus: target },
        method: "patch",
        path: "reading-status",
      });

      expect(mutation.status).toBe(200);
      expect(mutation.body).toEqual({
        affected: 1,
        items: [
          {
            bookId: upcoming,
            detailCode: "cycle_not_started",
            outcome: "skipped",
            reasonCode: "not_eligible",
          },
          { bookId: current, outcome: "succeeded" },
        ],
      });
      expect(predicted.body.items).toEqual([
        { bookId: upcoming, detailCode: "cycle_not_started", status: "blocked" },
        expect.objectContaining({ bookId: current, status: "ready" }),
      ]);
      const rows = await prisma.book.findMany({
        orderBy: { title: "asc" },
        select: { readingCycles: { select: { state: true } }, readingStatus: true },
        where: { userId },
      });
      expect(rows[0]?.readingStatus).toBe(target);
      expect(rows[1]).toEqual({ readingCycles: [{ state: "active" }], readingStatus: "reading" });
    },
  );

  it("decides by the state at the write, not by an outdated preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const [ready, already, blocked] = await Promise.all([
      seedBook({ ownershipStatus: "none", title: "Ready", userId }),
      seedBook({ ownershipStatus: "owned", title: "Already", userId }),
      seedBook({ ownershipStatus: "in_transit", title: "Blocked", userId }),
    ]);
    const bookIds = [ready, already, blocked];
    const predicted = await preview(accessToken, { bookIds, kind: "ownership", target: "owned" });
    expect(predicted.body.items.map(({ status }: { status: string }) => status)).toEqual([
      "ready",
      "already",
      "blocked",
    ]);
    await prisma.book.update({ data: { ownershipStatus: "owned" }, where: { id: ready } });
    await prisma.book.updateMany({
      data: { ownershipStatus: "none" },
      where: { id: { in: [already, blocked] } },
    });

    const mutation = await callBulk(accessToken, {
      body: { bookIds, ownershipStatus: "owned" },
      method: "patch",
      path: "ownership-status",
    });

    expect(mutation.body).toEqual({
      affected: 2,
      items: [
        { bookId: ready, outcome: "skipped", reasonCode: "already_set" },
        { bookId: already, outcome: "succeeded" },
        { bookId: blocked, outcome: "succeeded" },
      ],
    });
  });

  it("predicts the ownership mutation with and without an expected source", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const untouched = await seedBook({ title: "Untouched", userId });
    const wanted = await seedBook({ ownershipStatus: "want_to_buy", title: "Wanted", userId });
    const owned = await seedBook({ ownershipStatus: "owned", title: "Owned", userId });
    const priced = await seedBook({ title: "Priced", userId });
    await prisma.bookPurchaseInfo.create({ data: { bookId: priced } });
    const change = {
      bookIds: [untouched, wanted, owned, priced],
      kind: "ownership",
      target: "owned",
    };
    const before = await writtenState(userId);

    const open = await preview(accessToken, change);
    const guarded = await preview(accessToken, { ...change, expectedSource: "none" });

    const ready = { impacts: [], status: "ready" };
    const pricedItem = { bookId: priced, detailCode: "purchase_info_at_risk", status: "blocked" };
    expect(open.body.items).toEqual([
      { bookId: untouched, ...ready },
      { bookId: wanted, ...ready },
      { bookId: owned, status: "already" },
      pricedItem,
    ]);
    expect(guarded.body.items).toEqual([
      { bookId: untouched, ...ready },
      { bookId: wanted, detailCode: "source_changed", status: "blocked" },
      { bookId: owned, detailCode: "source_changed", status: "blocked" },
      pricedItem,
    ]);
    expect(await writtenState(userId)).toEqual(before);
  });
});
