import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import { BooksModule } from "../books.module.js";
import { BOOK_PURGE_QUEUE_NAME } from "../domain/book-purge.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const DELETED_AT = new Date("2026-03-01T10:00:00.000Z");
const EARLIER_DELETED_AT = new Date("2026-02-01T10:00:00.000Z");
const PURGE_AT = new Date("2026-03-31T10:00:00.000Z");

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<number> => Promise.resolve(1),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule],
    [{ provide: getQueueToken(BOOK_PURGE_QUEUE_NAME), useValue: queueStub }],
  );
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

type Mix = {
  accessToken: string;
  active: string;
  contested: string;
  foreign: string;
  ready: string;
  stale: string;
};

type Receipt = { bookId: string; expectedDeletedAt: string };

type RestoreRoute = "restore" | "restore-preview";

type SeedBookInput = {
  partNumber?: number;
  seriesId?: string;
  title: string;
  userId: string;
};

async function activeBookIds(bookIds: string[]): Promise<string[]> {
  const books = await prisma.book.findMany({
    select: { id: true },
    where: { deletedAt: null, id: { in: bookIds } },
  });
  return books.map((book) => book.id).sort();
}

function callRestore(
  accessToken: string,
  { receipts, route }: { receipts: Receipt[]; route: RestoreRoute },
): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/bulk/${route}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ receipts });
}

function receiptOf(bookId: string, deletedAt: Date = DELETED_AT): Receipt {
  return { bookId, expectedDeletedAt: deletedAt.toISOString() };
}

async function seedBook(data: SeedBookInput): Promise<string> {
  const book = await prisma.book.create({ data, select: { id: true } });
  return book.id;
}

async function seedMix(): Promise<Mix> {
  const { accessToken, userId } = await context.registerVerifyAndLogin();
  const stranger = await context.registerVerifyAndLogin({
    email: "stranger@example.com",
    nickname: "stranger",
  });
  const seriesId = await seedSeries(userId);
  const contested = await seedTrashedBook({ partNumber: 1, seriesId, title: "Contested", userId });
  await seedBook({ partNumber: 1, seriesId, title: "Took the slot", userId });
  return {
    accessToken,
    active: await seedBook({ title: "Active", userId }),
    contested,
    foreign: await seedTrashedBook({ title: "Foreign", userId: stranger.userId }),
    ready: await seedTrashedBook({ partNumber: 2, seriesId, title: "Ready", userId }),
    stale: await seedTrashedBook({ title: "Stale", userId }),
  };
}

async function seedSeries(userId: string): Promise<string> {
  const series = await prisma.series.create({
    data: { name: "Dune", normalizedName: "dune", userId },
    select: { id: true },
  });
  return series.id;
}

async function seedTrashedBook(input: SeedBookInput): Promise<string> {
  const book = await prisma.book.create({
    data: { ...input, deletedAt: DELETED_AT, purgeAt: PURGE_AT },
    select: { id: true },
  });
  return book.id;
}

function toMixReceipts(mix: Mix): Receipt[] {
  return [
    receiptOf(mix.foreign),
    receiptOf(mix.stale, EARLIER_DELETED_AT),
    receiptOf(mix.contested),
    receiptOf(mix.ready),
    receiptOf(mix.active),
    receiptOf(MISSING_UUID),
  ];
}

describe("bulk restore input", () => {
  it.each(["restore", "restore-preview"] as const)(
    "%s returns 401 without an access token",
    async (route) => {
      const res = await request(app.getHttpServer())
        .post(`/api/books/bulk/${route}`)
        .send({ receipts: [receiptOf(MISSING_UUID)] });

      expect(res.status).toBe(401);
    },
  );

  it.each(["restore", "restore-preview"] as const)(
    "%s returns 400 for a repeated book",
    async (route) => {
      const { accessToken } = await context.registerVerifyAndLogin();

      const res = await callRestore(accessToken, {
        receipts: [receiptOf(MISSING_UUID), receiptOf(MISSING_UUID, EARLIER_DELETED_AT)],
        route,
      });

      expect(res.status).toBe(400);
    },
  );

  it.each([
    { count: 20, route: "restore", status: 200 },
    { count: 21, route: "restore", status: 400 },
    { count: 100, route: "restore-preview", status: 200 },
    { count: 101, route: "restore-preview", status: 400 },
  ] as const)("$route answers $status for $count receipts", async ({ count, route, status }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const receipts = Array.from({ length: count }, () => receiptOf(randomUUID()));

    const res = await callRestore(accessToken, { receipts, route });

    expect(res.status).toBe(status);
  });
});

describe("POST /api/books/bulk/restore-preview", () => {
  it("classifies every receipt in request order and restores nothing", async () => {
    const mix = await seedMix();

    const res = await callRestore(mix.accessToken, {
      receipts: toMixReceipts(mix),
      route: "restore-preview",
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        { bookId: mix.foreign, status: "unavailable" },
        { bookId: mix.stale, status: "stale_version", title: "Stale" },
        {
          bookId: mix.contested,
          reason: "part_number_taken",
          status: "blocked",
          title: "Contested",
        },
        { bookId: mix.ready, status: "ready", title: "Ready" },
        { bookId: mix.active, status: "already_active", title: "Active" },
        { bookId: MISSING_UUID, status: "unavailable" },
      ],
    });
    expect(await activeBookIds([mix.contested, mix.foreign, mix.ready, mix.stale])).toEqual([]);
  });

  it("does not block a book because another trashed book has the same part number", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const seriesId = await seedSeries(userId);
    const first = await seedTrashedBook({ partNumber: 1, seriesId, title: "First", userId });
    await seedTrashedBook({ partNumber: 1, seriesId, title: "Second", userId });

    const res = await callRestore(accessToken, {
      receipts: [receiptOf(first)],
      route: "restore-preview",
    });

    expect(res.body.items).toEqual([{ bookId: first, status: "ready", title: "First" }]);
  });
});

describe("POST /api/books/bulk/restore", () => {
  it("restores the exact versions and reports why the rest stayed", async () => {
    const mix = await seedMix();

    const res = await callRestore(mix.accessToken, {
      receipts: toMixReceipts(mix),
      route: "restore",
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      affected: 1,
      items: [
        { bookId: mix.foreign, status: "unavailable" },
        { bookId: mix.stale, status: "stale_version" },
        { bookId: mix.contested, reason: "part_number_taken", status: "blocked" },
        { bookId: mix.ready, status: "restored" },
        { bookId: mix.active, status: "already_active" },
        { bookId: MISSING_UUID, status: "unavailable" },
      ],
    });
    expect(await activeBookIds([mix.contested, mix.foreign, mix.ready, mix.stale])).toEqual([
      mix.ready,
    ]);
  });

  it("keeps the committed books when one in the middle fails", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const first = await seedTrashedBook({ title: "First", userId });
    const broken = await seedTrashedBook({ title: "Broken", userId });
    const last = await seedTrashedBook({ title: "Last", userId });
    const goalSync = app.get(ReadingGoalSyncService);
    const syncBooks = goalSync.syncBooks.bind(goalSync);
    vi.spyOn(goalSync, "syncBooks").mockImplementation((input) =>
      input.bookIds.includes(broken)
        ? Promise.reject(new Error("goal sync broke"))
        : syncBooks(input),
    );

    const res = await callRestore(accessToken, {
      receipts: [receiptOf(first), receiptOf(broken), receiptOf(last)],
      route: "restore",
    });

    expect(res.body).toEqual({
      affected: 2,
      items: [
        { bookId: first, status: "restored" },
        { bookId: broken, status: "failed" },
        { bookId: last, status: "restored" },
      ],
    });
    expect(await activeBookIds([first, broken, last])).toEqual([first, last].sort());
  });

  it("reports restored when the purge job cannot be cancelled", async () => {
    vi.spyOn(queueStub, "remove").mockRejectedValue(new Error("redis is down"));
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const book = await seedTrashedBook({ title: "Dune", userId });

    const res = await callRestore(accessToken, { receipts: [receiptOf(book)], route: "restore" });

    expect(res.body).toEqual({ affected: 1, items: [{ bookId: book, status: "restored" }] });
    expect(await activeBookIds([book])).toEqual([book]);
  });
});
