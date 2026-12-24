import type { Nullable } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { QUEUE_VOLUME_BULK_MAX } from "@app/shared";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { defaultUserToday } from "../../../test/user-today.js";
import { AuthModule } from "../../auth/auth.module.js";
import { createOrder } from "../../delivery/api/book-order.fixtures.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { BookPurgeScheduler } from "../application/book-purge.scheduler.js";
import { BooksModule } from "../books.module.js";
import { BooksRepository } from "../infrastructure/books.repository.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

const storageStub = {
  delete: (): Promise<void> => Promise.resolve(),
  publicUrl: (key: string): string => `http://test.local/${key}`,
  put: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule],
    [{ provide: StoragePort, useValue: storageStub }],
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

type SeedBookInput = {
  authorId: string;
  coverMediaId?: Nullable<string>;
  isFavorite?: boolean;
  ownershipStatus?: string;
  queuePosition?: Nullable<number>;
  queuePriority?: Nullable<string>;
  readingStatus?: string;
  title?: string;
  userId: string;
  wishlistAddedAt?: Nullable<Date>;
};

async function linkTags(input: { bookIds: string[]; tagIds: string[] }): Promise<void> {
  await prisma.bookTag.createMany({
    data: input.bookIds.flatMap((bookId) => input.tagIds.map((tagId) => ({ bookId, tagId }))),
  });
}

function patch(accessToken: string, path: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/books/bulk/${path}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function post(accessToken: string, path: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/bulk/${path}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function readListOrder(listId: string): Promise<{ bookId: string; position: number }[]> {
  return prisma.bookListItem.findMany({
    orderBy: { position: "asc" },
    select: { bookId: true, position: true },
    where: { listId },
  });
}

function seedAuthor(input: { name: string; userId: string }): Promise<{ id: string }> {
  return prisma.author.create({
    data: { name: input.name, normalizedName: input.name.toLowerCase(), userId: input.userId },
    select: { id: true },
  });
}

function seedBook(input: SeedBookInput): Promise<{ id: string }> {
  return prisma.book.create({
    data: {
      authors: { create: [{ authorId: input.authorId, position: 0 }] },
      coverMediaId: input.coverMediaId ?? null,
      isFavorite: input.isFavorite ?? false,
      ownershipStatus: input.ownershipStatus ?? "none",
      queuePosition: input.queuePosition ?? null,
      queuePriority: input.queuePriority ?? null,
      readingStatus: input.readingStatus ?? "not_started",
      title: input.title ?? "Untitled",
      userId: input.userId,
      wishlistAddedAt: input.wishlistAddedAt ?? null,
    },
    select: { id: true },
  });
}

async function seedBooks(input: {
  authorId: string;
  count: number;
  userId: string;
}): Promise<string[]> {
  const books = await Promise.all(
    Array.from({ length: input.count }, (_, index) =>
      seedBook({ authorId: input.authorId, title: `Book ${index + 1}`, userId: input.userId }),
    ),
  );
  return books.map((book) => book.id);
}

function seedList(input: { name: string; userId: string }): Promise<{ id: string }> {
  return prisma.bookList.create({
    data: { name: input.name, normalizedName: input.name.toLowerCase(), userId: input.userId },
    select: { id: true },
  });
}

function seedMedia(input: { userId: string }): Promise<{ id: string }> {
  return prisma.mediaAsset.create({
    data: {
      contentType: "image/webp",
      height: 90,
      kind: "book_cover",
      sizeBytes: 1000,
      storageKey: `covers/${input.userId}/${Math.random()}`,
      userId: input.userId,
      width: 60,
    },
    select: { id: true },
  });
}

async function seedOutcomeMix(): Promise<{
  accessToken: string;
  changed: string;
  foreign: string;
  settled: string;
}> {
  const { accessToken, userId } = await context.registerVerifyAndLogin();
  const stranger = await context.registerVerifyAndLogin({
    email: "stranger@example.com",
    nickname: "stranger",
  });
  const author = await seedAuthor({ name: "Frank Herbert", userId });
  const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
  const changed = await seedBook({
    authorId: author.id,
    ownershipStatus: "want_to_buy",
    readingStatus: "reading",
    title: "Changed",
    userId,
  });
  const settled = await seedBook({
    authorId: author.id,
    isFavorite: true,
    ownershipStatus: "owned",
    readingStatus: "want_to_read",
    title: "Settled",
    userId,
  });
  const foreign = await seedBook({
    authorId: strangerAuthor.id,
    title: "Foreign",
    userId: stranger.userId,
  });
  return { accessToken, changed: changed.id, foreign: foreign.id, settled: settled.id };
}

function seedTag(input: { name: string; userId: string }): Promise<{ id: string }> {
  return prisma.tag.create({
    data: { name: input.name, normalizedName: input.name.toLowerCase(), userId: input.userId },
    select: { id: true },
  });
}

async function stampOldUpdatedAt(listId: string): Promise<Date> {
  const old = new Date("2020-01-01T00:00:00.000Z");
  await prisma.$executeRaw`UPDATE book_lists SET updated_at = ${old} WHERE id::text = ${listId}`;
  return old;
}

async function updatedAtOf(listId: string): Promise<Date> {
  const list = await prisma.bookList.findUniqueOrThrow({ where: { id: listId } });
  return list.updatedAt;
}

describe("PATCH /api/books/bulk per-book outcomes", () => {
  it.each([
    { body: { isFavorite: true }, path: "favorite" },
    { body: { ownershipStatus: "owned" }, path: "ownership-status" },
    { body: { readingStatus: "want_to_read" }, path: "reading-status" },
  ])("names what happened to every book of a mixed $path batch", async ({ body, path }) => {
    const { accessToken, changed, foreign, settled } = await seedOutcomeMix();

    const res = await patch(accessToken, path, {
      ...body,
      bookIds: [changed, settled, foreign, MISSING_UUID],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      affected: 1,
      items: [
        { bookId: changed, outcome: "succeeded" },
        { bookId: settled, outcome: "skipped", reasonCode: "already_set" },
        { bookId: foreign, outcome: "skipped", reasonCode: "unavailable" },
        { bookId: MISSING_UUID, outcome: "skipped", reasonCode: "unavailable" },
      ],
    });
  });
});

describe("PATCH /api/books/bulk/favorite", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer())
      .patch("/api/books/bulk/favorite")
      .send({ bookIds: [MISSING_UUID], isFavorite: true });

    expect(res.status).toBe(401);
  });

  it("returns 400 when bookIds is empty", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await patch(accessToken, "favorite", { bookIds: [], isFavorite: true });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "bookIds" })]),
    );
  });

  it("returns 400 when more than 100 bookIds are provided", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookIds = Array.from({ length: 101 }, () => randomUUID());

    const res = await patch(accessToken, "favorite", { bookIds, isFavorite: true });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "bookIds" })]),
    );
  });

  it("sets the favorite flag on the owned books and reports the affected count", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const first = await seedBook({ authorId: author.id, title: "A", userId });
    const second = await seedBook({ authorId: author.id, title: "B", userId });

    const res = await patch(accessToken, "favorite", {
      bookIds: [first.id, second.id],
      isFavorite: true,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ affected: 2 });
    const favorites = await prisma.book.count({ where: { isFavorite: true, userId } });
    expect(favorites).toBe(2);
  });

  it("never touches another user's books and counts only the owned ones", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const ownerAuthor = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const ownerBook = await seedBook({
      authorId: ownerAuthor.id,
      title: "Mine",
      userId: owner.userId,
    });
    const strangerBook = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });

    const res = await patch(owner.accessToken, "favorite", {
      bookIds: [ownerBook.id, strangerBook.id],
      isFavorite: true,
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const strangerRow = await prisma.book.findUniqueOrThrow({ where: { id: strangerBook.id } });
    expect(strangerRow.isFavorite).toBe(false);
  });

  it("stamps favoriteAddedAt only on rows that were not already favorites", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const alreadyFavoritedAt = new Date("2026-01-01T10:00:00.000Z");
    const already = await seedBook({
      authorId: author.id,
      isFavorite: true,
      title: "Already",
      userId,
    });
    await prisma.book.update({
      data: { favoriteAddedAt: alreadyFavoritedAt },
      where: { id: already.id },
    });
    const fresh = await seedBook({ authorId: author.id, title: "Fresh", userId });

    const res = await patch(accessToken, "favorite", {
      bookIds: [already.id, fresh.id],
      isFavorite: true,
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const alreadyRow = await prisma.book.findUniqueOrThrow({ where: { id: already.id } });
    expect(alreadyRow.favoriteAddedAt).toEqual(alreadyFavoritedAt);
    const freshRow = await prisma.book.findUniqueOrThrow({ where: { id: fresh.id } });
    expect(freshRow.isFavorite).toBe(true);
    expect(freshRow.favoriteAddedAt).not.toBeNull();
  });

  it("clears favoriteAddedAt when the books are unfavorited in bulk", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, isFavorite: true, title: "A", userId });
    await prisma.book.update({
      data: { favoriteAddedAt: new Date("2026-01-01T10:00:00.000Z") },
      where: { id: book.id },
    });

    const res = await patch(accessToken, "favorite", { bookIds: [book.id], isFavorite: false });

    expect(res.body).toMatchObject({ affected: 1 });
    const row = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(row.isFavorite).toBe(false);
    expect(row.favoriteAddedAt).toBeNull();
  });
});

describe("PATCH /api/books/bulk/reading-status", () => {
  it("changes the reading status and reports the affected count", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      readingStatus: "want_to_read",
      title: "A",
      userId,
    });

    const res = await patch(accessToken, "reading-status", {
      bookIds: [book.id],
      readingStatus: "finished",
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const row = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(row.readingStatus).toBe("finished");
  });

  it("keeps the progress row with its page and clears the cycle markers when moving to want_to_read", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      readingStatus: "reading",
      title: "A",
      userId,
    });
    await prisma.bookReadingProgress.create({
      data: { bookId: book.id, currentPage: 42, startedAt: new Date("2026-01-05T00:00:00.000Z") },
    });

    const res = await patch(accessToken, "reading-status", {
      bookIds: [book.id],
      readingStatus: "want_to_read",
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const progress = await prisma.bookReadingProgress.findUnique({ where: { bookId: book.id } });
    expect(progress).toMatchObject({
      abandonedAt: null,
      currentPage: 42,
      finishedAt: null,
      pausedAt: null,
      startedAt: null,
    });
  });

  it("keeps the reading progress when the new status still uses progress", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      readingStatus: "reading",
      title: "A",
      userId,
    });
    await prisma.bookReadingProgress.create({ data: { bookId: book.id, currentPage: 42 } });

    await patch(accessToken, "reading-status", { bookIds: [book.id], readingStatus: "paused" });

    const progress = await prisma.bookReadingProgress.findUnique({ where: { bookId: book.id } });
    expect(progress?.currentPage).toBe(42);
  });

  it.each([
    { from: "reading", to: "reading" },
    { from: "paused", to: "reading" },
    { from: "paused", to: "rereading" },
    { from: "finished", to: "rereading" },
    { from: "finished", to: "reading" },
    { from: "dnf", to: "reading" },
    { from: "dnf", to: "rereading" },
  ])("skips a $from book bulk-set to $to and leaves its status alone", async ({ from, to }) => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, readingStatus: from, title: "A", userId });

    const res = await patch(accessToken, "reading-status", {
      bookIds: [book.id],
      readingStatus: to,
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const row = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(row.readingStatus).toBe(from);
  });

  it.each([
    { impression: null, rating: 8, savedField: "rating", to: "want_to_read" },
    { impression: null, rating: 8, savedField: "rating", to: "not_started" },
    { impression: "Unforgettable", rating: null, savedField: "impression", to: "want_to_read" },
    { impression: "Unforgettable", rating: null, savedField: "impression", to: "not_started" },
  ])(
    "skips a finished book with a saved $savedField when bulk-reset to $to and keeps the value",
    async ({ impression, rating, to }) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({
        authorId: author.id,
        readingStatus: "finished",
        title: "A",
        userId,
      });
      await prisma.bookReadingProgress.create({
        data: { bookId: book.id, currentPage: 300, impression, rating },
      });

      const res = await patch(accessToken, "reading-status", {
        bookIds: [book.id],
        readingStatus: to,
      });

      expect(res.body).toMatchObject({ affected: 0 });
      const row = await prisma.book.findUniqueOrThrow({
        include: { readingProgress: true },
        where: { id: book.id },
      });
      expect(row.readingStatus).toBe("finished");
      expect(row.readingProgress).toMatchObject({ impression, rating });
    },
  );

  it("counts only the books whose status change was applied", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const fresh = await seedBook({
      authorId: author.id,
      readingStatus: "not_started",
      title: "Fresh",
      userId,
    });
    const alreadyThere = await seedBook({
      authorId: author.id,
      readingStatus: "want_to_read",
      title: "Already there",
      userId,
    });
    const unratedFinished = await seedBook({
      authorId: author.id,
      readingStatus: "finished",
      title: "Unrated",
      userId,
    });
    const ratedFinished = await seedBook({
      authorId: author.id,
      readingStatus: "finished",
      title: "Rated",
      userId,
    });
    await prisma.bookReadingProgress.create({
      data: { bookId: ratedFinished.id, currentPage: 300, rating: 9 },
    });

    const res = await patch(accessToken, "reading-status", {
      bookIds: [fresh.id, alreadyThere.id, unratedFinished.id, ratedFinished.id],
      readingStatus: "want_to_read",
    });

    expect(res.body).toMatchObject({ affected: 2 });
    const rows = await prisma.book.findMany({
      orderBy: { title: "asc" },
      select: { readingStatus: true, title: true },
      where: { userId },
    });
    expect(rows).toEqual([
      { readingStatus: "want_to_read", title: "Already there" },
      { readingStatus: "want_to_read", title: "Fresh" },
      { readingStatus: "finished", title: "Rated" },
      { readingStatus: "want_to_read", title: "Unrated" },
    ]);
  });
});

describe("PATCH /api/books/bulk/ownership-status", () => {
  it("skips a borrowed book and keeps its loan active with the reminder", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "borrowed_from_someone",
      title: "A",
      userId,
    });
    const loanContact = await prisma.loanContact.create({
      data: { name: "Olha", normalizedName: "olha", userId },
    });
    await prisma.bookLoan.create({
      data: {
        bookId: book.id,
        loanContactId: loanContact.id,
        personName: "Olha",
        remindBeforeDays: 3,
        remindToReturn: true,
        type: "borrowed_from_someone",
        userId,
      },
    });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "owned",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.ownershipStatus).toBe("borrowed_from_someone");
    const loan = await prisma.bookLoan.findFirstOrThrow({ where: { bookId: book.id } });
    expect(loan).toMatchObject({
      remindBeforeDays: 3,
      remindToReturn: true,
      returnedAt: null,
      status: "active",
    });
  });

  it("rejects bulk-setting a loan ownership status and leaves books unchanged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "none",
      title: "A",
      userId,
    });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "borrowed_from_someone",
    });

    expect(res.status).toBe(400);
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.ownershipStatus).toBe("none");
    const loans = await prisma.bookLoan.findMany({ where: { bookId: book.id } });
    expect(loans).toHaveLength(0);
  });

  it("skips an in_transit book and leaves its delivery active", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "in_transit",
      title: "A",
      userId,
    });
    const order = await prisma.bookOrder.create({ data: { storeName: "Yakaboo", userId } });
    const shipment = await prisma.shipment.create({
      data: { orderId: order.id, status: "ordered" },
    });
    const sibling = await seedBook({
      authorId: author.id,
      ownershipStatus: "in_transit",
      title: "B",
      userId,
    });
    await prisma.bookOrderItem.createMany({
      data: [
        { bookId: book.id, orderId: order.id, shipmentId: shipment.id },
        { bookId: sibling.id, orderId: order.id, shipmentId: shipment.id },
      ],
    });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "owned",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.ownershipStatus).toBe("in_transit");
    const items = await prisma.bookOrderItem.findMany({
      select: { cancelledAt: true },
      where: { bookId: { in: [book.id, sibling.id] } },
    });
    expect(items).toEqual([{ cancelledAt: null }, { cancelledAt: null }]);
    const stillActive = await prisma.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
    expect(stillActive.status).toBe("ordered");
  });

  it("skips a want_to_buy book with a purchase block bulk-set to owned and keeps the block", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "want_to_buy",
      title: "A",
      userId,
    });
    await prisma.bookPurchaseInfo.create({ data: { bookId: book.id, storeName: "Yakaboo" } });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "owned",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.ownershipStatus).toBe("want_to_buy");
    const purchase = await prisma.bookPurchaseInfo.findUnique({ where: { bookId: book.id } });
    expect(purchase?.storeName).toBe("Yakaboo");
  });

  it("skips a want_to_buy book with a purchase block bulk-set to none and keeps the block", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "want_to_buy",
      title: "A",
      userId,
    });
    await prisma.bookPurchaseInfo.create({ data: { bookId: book.id, storeName: "Yakaboo" } });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "none",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.ownershipStatus).toBe("want_to_buy");
    const purchase = await prisma.bookPurchaseInfo.findUnique({ where: { bookId: book.id } });
    expect(purchase?.storeName).toBe("Yakaboo");
  });

  it("leaves the entry date alone for a book already on the wishlist and stamps only the newcomer", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const alreadyWishlisted = new Date("2026-01-01T00:00:00.000Z");
    const veteran = await seedBook({
      authorId: author.id,
      ownershipStatus: "want_to_buy",
      title: "Veteran",
      userId,
      wishlistAddedAt: alreadyWishlisted,
    });
    const newcomer = await seedBook({
      authorId: author.id,
      ownershipStatus: "none",
      title: "Newcomer",
      userId,
    });

    await patch(accessToken, "ownership-status", {
      bookIds: [veteran.id, newcomer.id],
      ownershipStatus: "want_to_buy",
    });

    const stored = await prisma.book.findMany({
      orderBy: { title: "asc" },
      select: { title: true, wishlistAddedAt: true },
      where: { id: { in: [veteran.id, newcomer.id] } },
    });
    expect(stored[0]?.wishlistAddedAt).not.toBeNull();
    expect(stored[1]?.wishlistAddedAt).toEqual(alreadyWishlisted);
  });

  it("clears the entry date when a bulk change moves books off the wishlist", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "want_to_buy",
      title: "A",
      userId,
      wishlistAddedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    await patch(accessToken, "ownership-status", { bookIds: [book.id], ownershipStatus: "owned" });

    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.wishlistAddedAt).toBeNull();
  });

  it.each(["in_transit", "lent_to_someone"])(
    "rejects bulk-setting %s with 400 and writes nothing",
    async (target) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({ authorId: author.id, title: "A", userId });

      const res = await patch(accessToken, "ownership-status", {
        bookIds: [book.id],
        ownershipStatus: target,
      });

      expect(res.status).toBe(400);
      const stored = await prisma.book.findUniqueOrThrow({
        include: { loans: true, orderItems: true },
        where: { id: book.id },
      });
      expect(stored).toMatchObject({ loans: [], orderItems: [], ownershipStatus: "none" });
    },
  );

  it.each([
    { from: "none", to: "want_to_buy", wishlisted: true },
    { from: "none", to: "owned", wishlisted: false },
    { from: "want_to_buy", to: "owned", wishlisted: false },
    { from: "want_to_buy", to: "none", wishlisted: false },
    { from: "owned", to: "none", wishlisted: false },
  ])(
    "applies $from to $to without blockers and reports one affected book",
    async ({ from, to, wishlisted }) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({
        authorId: author.id,
        ownershipStatus: from,
        title: "A",
        userId,
        wishlistAddedAt: from === "want_to_buy" ? new Date("2026-01-01T00:00:00.000Z") : null,
      });

      const res = await patch(accessToken, "ownership-status", {
        bookIds: [book.id],
        ownershipStatus: to,
      });

      expect(res.body).toMatchObject({ affected: 1 });
      const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
      expect(stored.ownershipStatus).toBe(to);
      expect(stored.wishlistAddedAt !== null).toBe(wishlisted);
    },
  );

  it.each([
    { status: "none", wishlistAddedAt: null },
    { status: "owned", wishlistAddedAt: null },
    { status: "want_to_buy", wishlistAddedAt: new Date("2026-01-01T00:00:00.000Z") },
  ])(
    "does not count a book that is already $status and keeps its wishlist date",
    async ({ status, wishlistAddedAt }) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({
        authorId: author.id,
        ownershipStatus: status,
        title: "A",
        userId,
        wishlistAddedAt,
      });

      const res = await patch(accessToken, "ownership-status", {
        bookIds: [book.id],
        ownershipStatus: status,
      });

      expect(res.body).toMatchObject({ affected: 0 });
      const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
      expect(stored.ownershipStatus).toBe(status);
      expect(stored.wishlistAddedAt).toEqual(wishlistAddedAt);
    },
  );

  it("skips an owned book with a purchase block bulk-set to none and keeps the block", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "owned",
      title: "A",
      userId,
    });
    await prisma.bookPurchaseInfo.create({ data: { bookId: book.id, storeName: "Yakaboo" } });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "none",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({
      include: { purchaseInfo: true },
      where: { id: book.id },
    });
    expect(stored.ownershipStatus).toBe("owned");
    expect(stored.purchaseInfo?.storeName).toBe("Yakaboo");
  });

  it("skips an owned book with an active loan bulk-set to none and keeps the loan active", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "owned",
      title: "A",
      userId,
    });
    const loanContact = await prisma.loanContact.create({
      data: { name: "Olha", normalizedName: "olha", userId },
    });
    await prisma.bookLoan.create({
      data: {
        bookId: book.id,
        loanContactId: loanContact.id,
        personName: "Olha",
        type: "lent_to_someone",
        userId,
      },
    });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "none",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({
      include: { loans: true },
      where: { id: book.id },
    });
    expect(stored.ownershipStatus).toBe("owned");
    expect(stored.loans).toEqual([expect.objectContaining({ returnedAt: null, status: "active" })]);
  });

  it("skips a book with an active order item bulk-set to owned and keeps the item open", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({
      authorId: author.id,
      ownershipStatus: "want_to_buy",
      title: "A",
      userId,
    });
    const order = await prisma.bookOrder.create({ data: { storeName: "Yakaboo", userId } });
    await prisma.bookOrderItem.create({ data: { bookId: book.id, orderId: order.id } });

    const res = await patch(accessToken, "ownership-status", {
      bookIds: [book.id],
      ownershipStatus: "owned",
    });

    expect(res.body).toMatchObject({ affected: 0 });
    const stored = await prisma.book.findUniqueOrThrow({
      include: { orderItems: true },
      where: { id: book.id },
    });
    expect(stored.ownershipStatus).toBe("want_to_buy");
    expect(stored.orderItems).toEqual([
      expect.objectContaining({ cancelledAt: null, receivedAt: null }),
    ]);
  });

  it.each([
    {
      cancelledAt: null,
      itemState: "received",
      receivedAt: new Date("2026-02-01T00:00:00.000Z"),
    },
    {
      cancelledAt: new Date("2026-02-01T00:00:00.000Z"),
      itemState: "cancelled",
      receivedAt: null,
    },
  ])(
    "applies want_to_buy to owned when the only order item is already $itemState",
    async ({ cancelledAt, receivedAt }) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({
        authorId: author.id,
        ownershipStatus: "want_to_buy",
        title: "A",
        userId,
      });
      const order = await prisma.bookOrder.create({ data: { storeName: "Yakaboo", userId } });
      await prisma.bookOrderItem.create({
        data: { bookId: book.id, cancelledAt, orderId: order.id, receivedAt },
      });

      const res = await patch(accessToken, "ownership-status", {
        bookIds: [book.id],
        ownershipStatus: "owned",
      });

      expect(res.body).toMatchObject({ affected: 1 });
      const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
      expect(stored.ownershipStatus).toBe("owned");
    },
  );

  it("counts a repeated id once and ignores foreign and trashed books", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const ownerAuthor = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const mine = await seedBook({ authorId: ownerAuthor.id, title: "Mine", userId: owner.userId });
    const trashed = await seedBook({
      authorId: ownerAuthor.id,
      title: "Trashed",
      userId: owner.userId,
    });
    await prisma.book.update({
      data: {
        deletedAt: new Date("2026-02-01T00:00:00.000Z"),
        purgeAt: new Date("2026-03-03T00:00:00.000Z"),
      },
      where: { id: trashed.id },
    });
    const theirs = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });

    const res = await patch(owner.accessToken, "ownership-status", {
      bookIds: [mine.id, mine.id, trashed.id, theirs.id],
      ownershipStatus: "owned",
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const rows = await prisma.book.findMany({
      orderBy: { title: "asc" },
      select: { ownershipStatus: true, title: true },
      where: { id: { in: [mine.id, trashed.id, theirs.id] } },
    });
    expect(rows).toEqual([
      { ownershipStatus: "owned", title: "Mine" },
      { ownershipStatus: "none", title: "Theirs" },
      { ownershipStatus: "none", title: "Trashed" },
    ]);
  });
});

describe("POST /api/books/bulk/tags", () => {
  it("adds tags additively without removing existing ones or duplicating", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const existing = await seedTag({ name: "dragons", userId });
    const book = await prisma.book.create({
      data: {
        authors: { create: [{ authorId: author.id, position: 0 }] },
        tags: { create: [{ tagId: existing.id }] },
        title: "A",
        userId,
      },
      select: { id: true },
    });

    const res = await post(accessToken, "tags", {
      bookIds: [book.id],
      tags: ["dragons", "slow burn"],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const tags = await prisma.bookTag.findMany({ where: { bookId: book.id } });
    expect(tags).toHaveLength(2);
    const userTags = await prisma.tag.count({ where: { userId } });
    expect(userTags).toBe(2);
  });

  it("only affects the caller's own books", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const ownerAuthor = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const ownerBook = await seedBook({
      authorId: ownerAuthor.id,
      title: "Mine",
      userId: owner.userId,
    });
    const strangerBook = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });

    const res = await post(owner.accessToken, "tags", {
      bookIds: [ownerBook.id, strangerBook.id],
      tags: ["shared tag"],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const strangerTags = await prisma.bookTag.count({ where: { bookId: strangerBook.id } });
    expect(strangerTags).toBe(0);
  });

  it("counts only the books that gained at least one new tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const dragons = await seedTag({ name: "dragons", userId });
    const epic = await seedTag({ name: "epic", userId });
    const bookIds = await seedBooks({ authorId: author.id, count: 5, userId });
    await linkTags({ bookIds: bookIds.slice(0, 2), tagIds: [dragons.id, epic.id] });

    const res = await post(accessToken, "tags", { bookIds, tags: ["dragons", "epic"] });

    expect(res.body).toMatchObject({ affected: 3 });
    const links = await prisma.bookTag.count({ where: { bookId: { in: bookIds } } });
    expect(links).toBe(10);
  });

  it("reports zero affected when every book already carries every requested tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const dragons = await seedTag({ name: "dragons", userId });
    const epic = await seedTag({ name: "epic", userId });
    const bookIds = await seedBooks({ authorId: author.id, count: 5, userId });
    await linkTags({ bookIds, tagIds: [dragons.id, epic.id] });

    const res = await post(accessToken, "tags", { bookIds, tags: ["dragons", "epic"] });

    expect(res.body).toMatchObject({ affected: 0 });
    const links = await prisma.bookTag.count({ where: { bookId: { in: bookIds } } });
    expect(links).toBe(10);
  });

  it("rejects 14+2 as a whole and still applies 12+2", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const full = await seedBook({ authorId: author.id, title: "Full", userId });
    const roomy = await seedBook({ authorId: author.id, title: "Roomy", userId });
    const tagIds: string[] = [];
    for (let index = 1; index <= 14; index += 1) {
      tagIds.push((await seedTag({ name: `tag ${index}`, userId })).id);
    }
    await linkTags({ bookIds: [full.id], tagIds });
    await linkTags({ bookIds: [roomy.id], tagIds: tagIds.slice(0, 12) });

    const res = await post(accessToken, "tags", {
      bookIds: [full.id, roomy.id],
      tags: ["dragons", "epic"],
    });

    expect(res.body).toEqual({
      affected: 1,
      items: [
        {
          bookId: full.id,
          detailCode: "tag_limit",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
        { bookId: roomy.id, outcome: "succeeded" },
      ],
    });
    expect(await prisma.bookTag.count({ where: { bookId: full.id } })).toBe(14);
    expect(await prisma.bookTag.count({ where: { bookId: roomy.id } })).toBe(14);
  });

  it("creates no tag definition when every book is over the limit", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, title: "Full", userId });
    const tagIds: string[] = [];
    for (let index = 1; index <= 15; index += 1) {
      tagIds.push((await seedTag({ name: `tag ${index}`, userId })).id);
    }
    await linkTags({ bookIds: [book.id], tagIds });

    const res = await post(accessToken, "tags", { bookIds: [book.id], tags: ["dragons"] });

    expect(res.body).toMatchObject({ affected: 0 });
    expect(await prisma.tag.count({ where: { userId } })).toBe(15);
  });

  it("counts a book once when it gains two new tags", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, title: "A", userId });

    const res = await post(accessToken, "tags", {
      bookIds: [book.id],
      tags: ["dragons", "epic"],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const links = await prisma.bookTag.count({ where: { bookId: book.id } });
    expect(links).toBe(2);
  });

  it("counts a book repeated in bookIds once", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const first = await seedBook({ authorId: author.id, title: "A", userId });
    const second = await seedBook({ authorId: author.id, title: "B", userId });

    const res = await post(accessToken, "tags", {
      bookIds: [first.id, first.id, second.id],
      tags: ["dragons"],
    });

    expect(res.body).toMatchObject({ affected: 2 });
  });

  it("does not count or tag a trashed book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const mine = await seedBook({ authorId: author.id, title: "Mine", userId });
    const trashed = await seedBook({ authorId: author.id, title: "Trashed", userId });
    await prisma.book.update({
      data: {
        deletedAt: new Date("2026-02-01T00:00:00.000Z"),
        purgeAt: new Date("2026-03-03T00:00:00.000Z"),
      },
      where: { id: trashed.id },
    });

    const res = await post(accessToken, "tags", {
      bookIds: [mine.id, trashed.id],
      tags: ["dragons"],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const trashedTags = await prisma.bookTag.count({ where: { bookId: trashed.id } });
    expect(trashedTags).toBe(0);
  });
});

describe("POST /api/books/bulk/lists", () => {
  it("adds books to existing lists additively without duplicating", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const listA = await seedList({ name: "Gifts", userId });
    const listB = await seedList({ name: "Autumn", userId });
    const book = await prisma.book.create({
      data: {
        authors: { create: [{ authorId: author.id, position: 0 }] },
        lists: { create: [{ listId: listA.id, position: 1 }] },
        title: "A",
        userId,
      },
      select: { id: true },
    });

    const res = await post(accessToken, "lists", {
      bookIds: [book.id],
      listIds: [listA.id, listB.id],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const items = await prisma.bookListItem.findMany({ where: { bookId: book.id } });
    expect(items).toHaveLength(2);
  });

  it("creates new lists and adds the books to them", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, title: "A", userId });

    const res = await post(accessToken, "lists", {
      bookIds: [book.id],
      newLists: [{ name: "Autumn reads" }],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    const lists = await prisma.bookList.findMany({ where: { userId } });
    expect(lists).toHaveLength(1);
    const items = await prisma.bookListItem.findMany({ where: { bookId: book.id } });
    expect(items).toHaveLength(1);
  });

  it("appends new members at gapless positions after existing ones without duplicating", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Gifts", userId });
    const existing = await seedBook({ authorId: author.id, title: "Existing", userId });
    await prisma.bookListItem.create({
      data: { bookId: existing.id, listId: list.id, position: 1 },
    });
    const first = await seedBook({ authorId: author.id, title: "First", userId });
    const second = await seedBook({ authorId: author.id, title: "Second", userId });

    const res = await post(accessToken, "lists", {
      bookIds: [existing.id, first.id, second.id],
      listIds: [list.id],
    });

    expect(res.body).toMatchObject({ affected: 2 });
    const items = await prisma.bookListItem.findMany({
      orderBy: { position: "asc" },
      select: { bookId: true, position: true },
      where: { listId: list.id },
    });
    expect(items).toEqual([
      { bookId: existing.id, position: 1 },
      { bookId: first.id, position: 2 },
      { bookId: second.id, position: 3 },
    ]);
  });

  it("advances the list updatedAt after a bulk add", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Gifts", userId });
    const book = await seedBook({ authorId: author.id, title: "A", userId });
    const before = await stampOldUpdatedAt(list.id);

    await post(accessToken, "lists", { bookIds: [book.id], listIds: [list.id] }).expect(200);

    const after = await updatedAtOf(list.id);
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });

  it("counts only the books that joined at least one requested list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const gifts = await seedList({ name: "Gifts", userId });
    const autumn = await seedList({ name: "Autumn", userId });
    const bookIds = await seedBooks({ authorId: author.id, count: 5, userId });
    await prisma.bookListItem.createMany({
      data: [gifts.id, autumn.id].flatMap((listId) =>
        bookIds.slice(0, 2).map((bookId, index) => ({ bookId, listId, position: index + 1 })),
      ),
    });

    const res = await post(accessToken, "lists", { bookIds, listIds: [gifts.id, autumn.id] });

    expect(res.body).toMatchObject({ affected: 3 });
    const items = await prisma.bookListItem.count({ where: { bookId: { in: bookIds } } });
    expect(items).toBe(10);
  });

  it("reports zero affected and keeps the list order when every book is already a member", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Gifts", userId });
    const bookIds = await seedBooks({ authorId: author.id, count: 5, userId });
    const seededOrder = [...bookIds]
      .reverse()
      .map((bookId, index) => ({ bookId, position: index + 1 }));
    await prisma.bookListItem.createMany({
      data: seededOrder.map((item) => ({ ...item, listId: list.id })),
    });

    const res = await post(accessToken, "lists", { bookIds, listIds: [list.id] });

    expect(res.body).toMatchObject({ affected: 0 });
    expect(await readListOrder(list.id)).toEqual(seededOrder);
  });

  it("counts a book once when it joins several lists", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const gifts = await seedList({ name: "Gifts", userId });
    const autumn = await seedList({ name: "Autumn", userId });
    const newInBoth = await seedBook({ authorId: author.id, title: "A", userId });
    const newInOne = await seedBook({ authorId: author.id, title: "B", userId });
    const memberOfBoth = await seedBook({ authorId: author.id, title: "C", userId });
    await prisma.bookListItem.createMany({
      data: [
        { bookId: newInOne.id, listId: gifts.id, position: 1 },
        { bookId: memberOfBoth.id, listId: gifts.id, position: 2 },
        { bookId: memberOfBoth.id, listId: autumn.id, position: 1 },
      ],
    });

    const res = await post(accessToken, "lists", {
      bookIds: [newInBoth.id, newInOne.id, memberOfBoth.id],
      listIds: [gifts.id, autumn.id],
    });

    expect(res.body).toMatchObject({ affected: 2 });
  });

  it("reports zero affected and keeps positions when the same payload is sent again", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Gifts", userId });
    const bookIds = await seedBooks({ authorId: author.id, count: 3, userId });
    const payload = { bookIds, listIds: [list.id] };
    const firstRun = await post(accessToken, "lists", payload);
    expect(firstRun.body).toMatchObject({ affected: 3 });
    const orderAfterFirstRun = await readListOrder(list.id);

    const res = await post(accessToken, "lists", payload);

    expect(res.body).toMatchObject({ affected: 0 });
    expect(await readListOrder(list.id)).toEqual(orderAfterFirstRun);
  });

  it("counts a book repeated in bookIds once and adds it to the list once", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Gifts", userId });
    const first = await seedBook({ authorId: author.id, title: "First", userId });
    const second = await seedBook({ authorId: author.id, title: "Second", userId });

    const res = await post(accessToken, "lists", {
      bookIds: [first.id, first.id, second.id],
      listIds: [list.id],
    });

    expect(res.body).toMatchObject({ affected: 2 });
    expect(await readListOrder(list.id)).toEqual([
      { bookId: first.id, position: 1 },
      { bookId: second.id, position: 2 },
    ]);
  });

  it("does not count or add foreign and trashed books while adding an own active one", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const ownerAuthor = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const list = await seedList({ name: "Gifts", userId: owner.userId });
    const trashed = await seedBook({
      authorId: ownerAuthor.id,
      title: "Trashed",
      userId: owner.userId,
    });
    await prisma.book.update({
      data: {
        deletedAt: new Date("2026-02-01T00:00:00.000Z"),
        purgeAt: new Date("2026-03-03T00:00:00.000Z"),
      },
      where: { id: trashed.id },
    });
    const theirs = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });
    const mine = await seedBook({ authorId: ownerAuthor.id, title: "Mine", userId: owner.userId });

    const res = await post(owner.accessToken, "lists", {
      bookIds: [trashed.id, theirs.id, mine.id],
      listIds: [list.id],
    });

    expect(res.body).toMatchObject({ affected: 1 });
    expect(await readListOrder(list.id)).toEqual([{ bookId: mine.id, position: 1 }]);
  });
});

describe("POST /api/books/bulk/reading-queue", () => {
  it("queues unqueued books with sequential positions in input order", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const first = await seedBook({ authorId: author.id, title: "A", userId });
    const second = await seedBook({ authorId: author.id, title: "B", userId });
    const third = await seedBook({ authorId: author.id, title: "C", userId });

    const res = await post(accessToken, "reading-queue", {
      bookIds: [first.id, second.id, third.id],
    });

    expect(res.body).toMatchObject({ affected: 3 });
    const rows = await prisma.book.findMany({
      orderBy: { queuePosition: "asc" },
      select: { queuePosition: true, queuePriority: true, title: true },
      where: { userId },
    });
    expect(rows).toEqual([
      { queuePosition: 1, queuePriority: "normal", title: "A" },
      { queuePosition: 2, queuePriority: "normal", title: "B" },
      { queuePosition: 3, queuePriority: "normal", title: "C" },
    ]);
  });

  it("skips books that are already queued and appends after the highest position", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const queued = await seedBook({
      authorId: author.id,
      queuePosition: 3,
      queuePriority: "high",
      title: "Queued",
      userId,
    });
    const fresh1 = await seedBook({ authorId: author.id, title: "Fresh1", userId });
    const fresh2 = await seedBook({ authorId: author.id, title: "Fresh2", userId });

    const res = await post(accessToken, "reading-queue", {
      bookIds: [fresh2.id, fresh1.id, queued.id],
    });

    expect(res.body).toMatchObject({ affected: 2 });
    const queuedRow = await prisma.book.findUniqueOrThrow({ where: { id: queued.id } });
    expect(queuedRow.queuePosition).toBe(3);
    const fresh2Row = await prisma.book.findUniqueOrThrow({ where: { id: fresh2.id } });
    const fresh1Row = await prisma.book.findUniqueOrThrow({ where: { id: fresh1.id } });
    expect(fresh2Row.queuePosition).toBe(4);
    expect(fresh1Row.queuePosition).toBe(5);
  });

  it.each(["finished", "dnf", "reading", "rereading"])(
    "leaves a %s book out of the queue and reports nothing affected",
    async (readingStatus) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      const book = await seedBook({ authorId: author.id, readingStatus, title: "A", userId });

      const res = await post(accessToken, "reading-queue", { bookIds: [book.id] });

      expect(res.body).toMatchObject({ affected: 0 });
      const row = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
      expect(row.queuePosition).toBeNull();
    },
  );

  it.each(["paused", "not_started", "want_to_read"])(
    "appends a %s book after the current last position",
    async (readingStatus) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const author = await seedAuthor({ name: "Frank Herbert", userId });
      await seedBook({
        authorId: author.id,
        queuePosition: 1,
        queuePriority: "normal",
        title: "Queued",
        userId,
      });
      const book = await seedBook({ authorId: author.id, readingStatus, title: "A", userId });

      const res = await post(accessToken, "reading-queue", { bookIds: [book.id] });

      expect(res.body).toMatchObject({ affected: 1 });
      const row = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
      expect(row.queuePosition).toBe(2);
    },
  );

  it("appends the eligible books in input order without holes and counts a repeated id once", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    await seedBook({
      authorId: author.id,
      queuePosition: 1,
      queuePriority: "normal",
      title: "Queued",
      userId,
    });
    const paused = await seedBook({
      authorId: author.id,
      readingStatus: "paused",
      title: "Paused",
      userId,
    });
    const finished = await seedBook({
      authorId: author.id,
      readingStatus: "finished",
      title: "Finished",
      userId,
    });
    const wanted = await seedBook({
      authorId: author.id,
      readingStatus: "want_to_read",
      title: "Wanted",
      userId,
    });
    const reading = await seedBook({
      authorId: author.id,
      readingStatus: "reading",
      title: "Reading",
      userId,
    });
    const fresh = await seedBook({ authorId: author.id, title: "Fresh", userId });

    const res = await post(accessToken, "reading-queue", {
      bookIds: [wanted.id, finished.id, paused.id, reading.id, wanted.id, fresh.id],
    });

    expect(res.body).toMatchObject({ affected: 3 });
    const rows = await prisma.book.findMany({
      orderBy: { queuePosition: "asc" },
      select: { queuePosition: true, title: true },
      where: { queuePosition: { not: null }, userId },
    });
    expect(rows).toEqual([
      { queuePosition: 1, title: "Queued" },
      { queuePosition: 2, title: "Wanted" },
      { queuePosition: 3, title: "Paused" },
      { queuePosition: 4, title: "Fresh" },
    ]);
  });
});

describe("POST /api/books/bulk/delete", () => {
  it("moves the owned books to the trash and reports the affected count", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const first = await seedBook({ authorId: author.id, title: "A", userId });
    const second = await seedBook({ authorId: author.id, title: "B", userId });

    const res = await post(accessToken, "delete", { bookIds: [first.id, second.id] });

    expect(res.body).toEqual({
      affected: 2,
      items: [
        {
          bookId: first.id,
          deletedAt: expect.any(String),
          purgeAt: expect.any(String),
          status: "deleted",
        },
        {
          bookId: second.id,
          deletedAt: expect.any(String),
          purgeAt: expect.any(String),
          status: "deleted",
        },
      ],
    });
    const active = await prisma.book.count({ where: { deletedAt: null, userId } });
    expect(active).toBe(0);
    const trashed = await prisma.book.count({ where: { deletedAt: { not: null }, userId } });
    expect(trashed).toBe(2);
  });

  it("keeps the cover of a trashed book so a restore still has its image", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const media = await seedMedia({ userId });
    const book = await seedBook({
      authorId: author.id,
      coverMediaId: media.id,
      title: "A",
      userId,
    });

    await post(accessToken, "delete", { bookIds: [book.id] });

    const mediaRow = await prisma.mediaAsset.findUnique({ where: { id: media.id } });
    expect(mediaRow).not.toBeNull();
  });

  it("keeps a cover that is still referenced by another book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const media = await seedMedia({ userId });
    const first = await seedBook({
      authorId: author.id,
      coverMediaId: media.id,
      title: "A",
      userId,
    });
    await seedBook({ authorId: author.id, coverMediaId: media.id, title: "B", userId });

    await post(accessToken, "delete", { bookIds: [first.id] });

    const mediaRow = await prisma.mediaAsset.findUnique({ where: { id: media.id } });
    expect(mediaRow).not.toBeNull();
  });

  it("never deletes another user's books and counts only the owned ones", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const ownerAuthor = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const ownerBook = await seedBook({
      authorId: ownerAuthor.id,
      title: "Mine",
      userId: owner.userId,
    });
    const strangerBook = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });

    const res = await post(owner.accessToken, "delete", {
      bookIds: [ownerBook.id, strangerBook.id],
    });

    expect(res.body).toEqual({
      affected: 1,
      items: [
        {
          bookId: ownerBook.id,
          deletedAt: expect.any(String),
          purgeAt: expect.any(String),
          status: "deleted",
        },
        { bookId: strangerBook.id, status: "unavailable" },
      ],
    });
    const strangerRow = await prisma.book.findUnique({ where: { id: strangerBook.id } });
    expect(strangerRow).not.toBeNull();
  });
});

const DELETE_FIXTURE = {
  earlierTrash: {
    deletedAt: new Date("2026-03-01T00:00:00.000Z"),
    purgeAt: new Date("2026-03-31T00:00:00.000Z"),
  },
  loanDate: defaultUserToday(),
} as const;

type BlockedBooks = { borrowed: string; lent: string; ordered: string };

async function seedBlockedBooks(input: {
  accessToken: string;
  authorId: string;
  userId: string;
}): Promise<BlockedBooks> {
  const lent = await seedBook({
    authorId: input.authorId,
    ownershipStatus: "owned",
    title: "Lent",
    userId: input.userId,
  });
  const borrowed = await seedBook({
    authorId: input.authorId,
    title: "Borrowed",
    userId: input.userId,
  });
  const ordered = await seedBook({
    authorId: input.authorId,
    title: "Ordered",
    userId: input.userId,
  });
  await startLoan({ accessToken: input.accessToken, bookId: lent.id, direction: "lent" });
  await startLoan({ accessToken: input.accessToken, bookId: borrowed.id, direction: "borrowed" });
  await createOrder({
    accessToken: input.accessToken,
    app,
    input: { isFree: true, items: [{ bookId: ordered.id }], storeName: "Yakaboo" },
  });
  return { borrowed: borrowed.id, lent: lent.id, ordered: ordered.id };
}

async function seedTrashedBook(input: { authorId: string; userId: string }): Promise<string> {
  const book = await seedBook({ authorId: input.authorId, title: "Trashed", userId: input.userId });
  await prisma.book.update({ data: DELETE_FIXTURE.earlierTrash, where: { id: book.id } });
  return book.id;
}

async function startLoan(input: {
  accessToken: string;
  bookId: string;
  direction: "borrowed" | "lent";
}): Promise<void> {
  const res = await request(app.getHttpServer())
    .post(`/api/books/${input.bookId}/loan`)
    .set("Authorization", `Bearer ${input.accessToken}`)
    .send({ direction: input.direction, loanDate: DELETE_FIXTURE.loanDate, personName: "Olha" });
  expect(res.status).toBe(200);
}

describe("POST /api/books/bulk/delete-preview", () => {
  it("returns 401 without an access token", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/books/bulk/delete-preview")
      .send({ bookIds: [MISSING_UUID] });

    expect(res.status).toBe(401);
  });

  it("classifies five eligible, three blocked and two unavailable books in request order without duplicates", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const author = await seedAuthor({ name: "Frank Herbert", userId: owner.userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const [first, second, third, fourth, fifth] = await seedBooks({
      authorId: author.id,
      count: 5,
      userId: owner.userId,
    });
    const blocked = await seedBlockedBooks({
      accessToken: owner.accessToken,
      authorId: author.id,
      userId: owner.userId,
    });
    const foreign = await seedBook({
      authorId: strangerAuthor.id,
      title: "Theirs",
      userId: stranger.userId,
    });

    const res = await post(owner.accessToken, "delete-preview", {
      bookIds: [
        first,
        blocked.lent,
        foreign.id,
        second,
        first,
        blocked.borrowed,
        third,
        MISSING_UUID,
        blocked.ordered,
        fourth,
        blocked.lent,
        fifth,
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        { bookId: first, status: "eligible" },
        { bookId: blocked.lent, reasons: ["active_loan"], status: "blocked" },
        { bookId: foreign.id, status: "unavailable" },
        { bookId: second, status: "eligible" },
        { bookId: blocked.borrowed, reasons: ["active_loan"], status: "blocked" },
        { bookId: third, status: "eligible" },
        { bookId: MISSING_UUID, status: "unavailable" },
        { bookId: blocked.ordered, reasons: ["active_delivery"], status: "blocked" },
        { bookId: fourth, status: "eligible" },
        { bookId: fifth, status: "eligible" },
      ],
    });
  });

  it("reports an owned book that is already in the trash as unavailable", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const trashedId = await seedTrashedBook({ authorId: author.id, userId });

    const res = await post(accessToken, "delete-preview", { bookIds: [trashedId] });

    expect(res.body).toEqual({ items: [{ bookId: trashedId, status: "unavailable" }] });
  });

  it("moves nothing to the trash", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, userId });

    await post(accessToken, "delete-preview", { bookIds: [book.id] }).expect(200);

    const row = await prisma.book.findUniqueOrThrow({
      select: { deletedAt: true },
      where: { id: book.id },
    });
    expect(row.deletedAt).toBeNull();
  });

  it("returns 400 for an empty selection", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await post(accessToken, "delete-preview", { bookIds: [] });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "bookIds" })]),
    );
  });
});

describe("POST /api/books/bulk/delete per-item outcomes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { bookIds: [], name: "an empty selection" },
    { bookIds: Array.from({ length: 101 }, () => randomUUID()), name: "more than 100 ids" },
    { bookIds: ["not-a-uuid"], name: "an id that is not a uuid" },
  ])("returns 400 for $name", async ({ bookIds }) => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await post(accessToken, "delete", { bookIds });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: expect.stringMatching(/^bookIds/) }),
      ]),
    );
  });

  it("reports each requested book once, in request order, and counts only the deleted ones", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const free = await seedBook({ authorId: author.id, title: "Free", userId });
    const otherFree = await seedBook({ authorId: author.id, title: "Other free", userId });
    const blocked = await seedBlockedBooks({ accessToken, authorId: author.id, userId });
    const trashedId = await seedTrashedBook({ authorId: author.id, userId });

    const res = await post(accessToken, "delete", {
      bookIds: [
        free.id,
        blocked.lent,
        trashedId,
        blocked.ordered,
        otherFree.id,
        MISSING_UUID,
        free.id,
        blocked.borrowed,
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      affected: 2,
      items: [
        {
          bookId: free.id,
          deletedAt: expect.any(String),
          purgeAt: expect.any(String),
          status: "deleted",
        },
        { bookId: blocked.lent, reasons: ["active_loan"], status: "blocked" },
        { bookId: trashedId, status: "already_trashed" },
        { bookId: blocked.ordered, reasons: ["active_delivery"], status: "blocked" },
        {
          bookId: otherFree.id,
          deletedAt: expect.any(String),
          purgeAt: expect.any(String),
          status: "deleted",
        },
        { bookId: MISSING_UUID, status: "unavailable" },
        { bookId: blocked.borrowed, reasons: ["active_loan"], status: "blocked" },
      ],
    });
  });

  it("returns the trash stamps the database recorded for each deleted book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedBook({ authorId: author.id, userId });

    const res = await post(accessToken, "delete", { bookIds: [book.id] });

    const row = await prisma.book.findUniqueOrThrow({
      select: { deletedAt: true, purgeAt: true },
      where: { id: book.id },
    });
    expect(res.body.items).toEqual([
      {
        bookId: book.id,
        deletedAt: row.deletedAt?.toISOString(),
        purgeAt: row.purgeAt?.toISOString(),
        status: "deleted",
      },
    ]);
  });

  it("leaves the blocked books active in the library", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const blocked = await seedBlockedBooks({ accessToken, authorId: author.id, userId });

    await post(accessToken, "delete", {
      bookIds: [blocked.lent, blocked.borrowed, blocked.ordered],
    }).expect(200);

    const trashedCount = await prisma.book.count({ where: { deletedAt: { not: null }, userId } });
    expect(trashedCount).toBe(0);
  });

  it("keeps the original trash stamps of a book that was already in the trash", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const trashedId = await seedTrashedBook({ authorId: author.id, userId });

    await post(accessToken, "delete", { bookIds: [trashedId] }).expect(200);

    const row = await prisma.book.findUniqueOrThrow({
      select: { deletedAt: true, purgeAt: true },
      where: { id: trashedId },
    });
    expect(row).toEqual(DELETE_FIXTURE.earlierTrash);
  });

  it("closes the reading queue gap left by the deleted books", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const queued = await Promise.all(
      ["Q1", "Q2", "Q3", "Q4"].map((title, index) =>
        seedBook({
          authorId: author.id,
          queuePosition: index + 1,
          queuePriority: "normal",
          title,
          userId,
        }),
      ),
    );
    const [, second, , fourth] = queued;

    await post(accessToken, "delete", { bookIds: [second?.id, fourth?.id] }).expect(200);

    const books = await prisma.book.findMany({
      orderBy: { title: "asc" },
      select: { queuePosition: true, title: true },
      where: { userId },
    });
    expect(books).toEqual([
      { queuePosition: 1, title: "Q1" },
      { queuePosition: null, title: "Q2" },
      { queuePosition: 2, title: "Q3" },
      { queuePosition: null, title: "Q4" },
    ]);
  });

  it("schedules a purge job only for the books that were deleted", async () => {
    const scheduleMany = vi
      .spyOn(app.get(BookPurgeScheduler), "scheduleMany")
      .mockResolvedValue(undefined);
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const free = await seedBook({ authorId: author.id, title: "Free", userId });
    const blocked = await seedBlockedBooks({ accessToken, authorId: author.id, userId });
    const trashedId = await seedTrashedBook({ authorId: author.id, userId });

    await post(accessToken, "delete", {
      bookIds: [blocked.lent, free.id, trashedId, MISSING_UUID, blocked.ordered],
    }).expect(200);

    expect(scheduleMany).toHaveBeenCalledTimes(1);
    expect(scheduleMany).toHaveBeenCalledWith({ bookIds: [free.id], userId });
  });

  it("schedules no purge job when every requested book is blocked", async () => {
    const scheduleMany = vi
      .spyOn(app.get(BookPurgeScheduler), "scheduleMany")
      .mockResolvedValue(undefined);
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const blocked = await seedBlockedBooks({ accessToken, authorId: author.id, userId });

    await post(accessToken, "delete", { bookIds: [blocked.lent, blocked.ordered] }).expect(200);

    expect(scheduleMany).not.toHaveBeenCalled();
  });
});

function seedPagesBook(input: {
  authorId: string;
  currentPage?: Nullable<number>;
  pagesCount?: Nullable<number>;
  pagesCountUnavailable?: boolean;
  userId: string;
}): Promise<{ id: string; updatedAt: Date }> {
  const currentPage = input.currentPage ?? null;
  return prisma.book.create({
    data: {
      authors: { create: [{ authorId: input.authorId, position: 0 }] },
      pagesCount: input.pagesCount ?? null,
      pagesCountUnavailable: input.pagesCountUnavailable ?? false,
      readingProgress: currentPage === null ? undefined : { create: { currentPage } },
      readingStatus: "reading",
      title: "Pages book",
      userId: input.userId,
    },
    select: { id: true, updatedAt: true },
  });
}

describe("PATCH /api/books/bulk/pages-count", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer())
      .patch("/api/books/bulk/pages-count")
      .send({ items: [] });

    expect(res.status).toBe(401);
  });

  it("updates owned books and reports foreign books as not_found", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const strangerAuthor = await seedAuthor({ name: "Isaac Asimov", userId: stranger.userId });
    const first = await seedPagesBook({ authorId: author.id, userId });
    const second = await seedPagesBook({ authorId: author.id, userId });
    const foreign = await seedPagesBook({ authorId: strangerAuthor.id, userId: stranger.userId });

    const res = await patch(accessToken, "pages-count", {
      items: [
        {
          bookId: first.id,
          expectedUpdatedAt: first.updatedAt.toISOString(),
          kind: "pages_count",
          pagesCount: 300,
        },
        {
          bookId: second.id,
          expectedUpdatedAt: second.updatedAt.toISOString(),
          kind: "pages_count",
          pagesCount: 250,
        },
        {
          bookId: foreign.id,
          expectedUpdatedAt: foreign.updatedAt.toISOString(),
          kind: "pages_count",
          pagesCount: 100,
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.updated).toHaveLength(2);
    expect(res.body.updated).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(res.body.failed).toEqual([{ bookId: foreign.id, reason: "not_found" }]);

    const firstRow = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true },
      where: { id: first.id },
    });
    expect(firstRow.pagesCount).toBe(300);
    const foreignRow = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true },
      where: { id: foreign.id },
    });
    expect(foreignRow.pagesCount).toBeNull();
  });

  it("fails as stale and does not write when the expected updatedAt does not match", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedPagesBook({ authorId: author.id, pagesCount: 100, userId });

    const res = await patch(accessToken, "pages-count", {
      items: [
        {
          bookId: book.id,
          expectedUpdatedAt: new Date("2020-01-01T00:00:00.000Z").toISOString(),
          kind: "pages_count",
          pagesCount: 555,
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.updated).toEqual([]);
    expect(res.body.failed).toEqual([{ bookId: book.id, reason: "stale" }]);

    const row = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true },
      where: { id: book.id },
    });
    expect(row.pagesCount).toBe(100);
  });

  it("waits for a progress write in flight and never leaves the page above the page count", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedPagesBook({
      authorId: author.id,
      currentPage: 50,
      pagesCount: 300,
      userId,
    });
    const booksRepository = app.get(BooksRepository);

    const { pagesChange } = await prisma.$transaction(async (tx) => {
      await booksRepository.acquireBookLock(book.id, tx);
      const pendingChange = patch(accessToken, "pages-count", {
        items: [
          {
            bookId: book.id,
            expectedUpdatedAt: book.updatedAt.toISOString(),
            kind: "pages_count",
            pagesCount: 100,
          },
        ],
      }).then((response) => response);
      await waitForLockWaiter(prisma);
      await tx.bookReadingProgress.update({
        data: { currentPage: 250 },
        where: { bookId: book.id },
      });
      return { pagesChange: pendingChange };
    }, LOCK_HOLDER_TRANSACTION);

    expect((await pagesChange).body.updated).toEqual([]);
    const row = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true, readingProgress: { select: { currentPage: true } } },
      where: { id: book.id },
    });
    expect(row).toEqual({ pagesCount: 300, readingProgress: { currentPage: 250 } });
  });

  it("blocks a page count below the stored current page", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedPagesBook({
      authorId: author.id,
      currentPage: 250,
      pagesCount: 400,
      userId,
    });

    const res = await patch(accessToken, "pages-count", {
      items: [
        {
          bookId: book.id,
          expectedUpdatedAt: book.updatedAt.toISOString(),
          kind: "pages_count",
          pagesCount: 200,
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.updated).toEqual([]);
    expect(res.body.failed).toEqual([{ bookId: book.id, reason: "below_current_page" }]);

    const row = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true },
      where: { id: book.id },
    });
    expect(row.pagesCount).toBe(400);
  });

  it("clears the unavailable flag when a real page count is provided", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedPagesBook({ authorId: author.id, pagesCountUnavailable: true, userId });

    const res = await patch(accessToken, "pages-count", {
      items: [
        {
          bookId: book.id,
          expectedUpdatedAt: book.updatedAt.toISOString(),
          kind: "pages_count",
          pagesCount: 288,
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.updated).toEqual([book.id]);
    expect(res.body.failed).toEqual([]);

    const row = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true, pagesCountUnavailable: true },
      where: { id: book.id },
    });
    expect(row.pagesCount).toBe(288);
    expect(row.pagesCountUnavailable).toBe(false);
  });

  it("marks the pages count as unavailable without touching the stored page count", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const book = await seedPagesBook({ authorId: author.id, pagesCount: 321, userId });

    const res = await patch(accessToken, "pages-count", {
      items: [
        {
          bookId: book.id,
          expectedUpdatedAt: book.updatedAt.toISOString(),
          kind: "pages_count_unavailable",
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.updated).toEqual([book.id]);
    expect(res.body.failed).toEqual([]);

    const row = await prisma.book.findUniqueOrThrow({
      select: { pagesCount: true, pagesCountUnavailable: true },
      where: { id: book.id },
    });
    expect(row.pagesCountUnavailable).toBe(true);
    expect(row.pagesCount).toBe(321);
  });

  it("returns 400 when more items than the bulk maximum are provided", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const items = Array.from({ length: QUEUE_VOLUME_BULK_MAX + 1 }, () => ({
      bookId: randomUUID(),
      expectedUpdatedAt: new Date().toISOString(),
      kind: "pages_count",
      pagesCount: 100,
    }));

    const res = await patch(accessToken, "pages-count", { items });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "items" })]),
    );
  });
});

describe("POST /api/books/bulk/lists after an undoable removal", () => {
  it("clears the return marker of a book it adds back to the list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await seedAuthor({ name: "Frank Herbert", userId });
    const list = await seedList({ name: "Undo shelf", userId });
    const book = await seedBook({ authorId: author.id, title: "Dune", userId });
    await prisma.bookListItem.create({ data: { bookId: book.id, listId: list.id, position: 1 } });
    await request(app.getHttpServer())
      .post(`/api/lists/${list.id}/books/remove`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ bookIds: [book.id] })
      .expect(200);
    const markersBefore = await prisma.listMembershipReturnMarker.count({
      where: { listId: list.id },
    });

    await post(accessToken, "lists", { bookIds: [book.id], listIds: [list.id] }).expect(200);

    expect(markersBefore).toBe(1);
    expect(await prisma.listMembershipReturnMarker.count({ where: { listId: list.id } })).toBe(0);
  });
});
