import type { AddBooksToListInput } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { RemoveBooksFromListResultSchema } from "@app/shared";
import { addHours, isAfter, isBefore, subHours } from "date-fns";
import { createHash, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { BooksModule } from "../books.module.js";
import { LIST_LIMITS } from "../infrastructure/list-membership.repository.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

type ListOfFive = {
  books: { a: string; b: string; c: string; d: string; e: string };
  listId: string;
};

type RankedBook = { id: string; position: number };

type ReturnItem = { bookId: string; returnToken: string };

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ListsModule]);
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

function addBooks(accessToken: string, listId: string, bookIds: string[]): request.Test {
  return request(app.getHttpServer())
    .post(`/api/lists/${listId}/books`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ bookIds });
}

function addBooksWith(
  accessToken: string,
  listId: string,
  body: AddBooksToListInput,
): request.Test {
  return request(app.getHttpServer())
    .post(`/api/lists/${listId}/books`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

async function createBook(userId: string, title?: string): Promise<string> {
  const book = await prisma.book.create({
    data: {
      firstAuthorName: "",
      readingStatus: "not_started",
      title: title ?? `Book ${randomUUID()}`,
      userId,
    },
  });
  return book.id;
}

async function createList(userId: string, name = "My list"): Promise<string> {
  const created = await prisma.bookList.create({
    data: { name, normalizedName: name.trim().toLowerCase(), userId },
  });
  return created.id;
}

function moveBook(
  accessToken: string,
  listId: string,
  bookId: string,
  direction: "down" | "up",
): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/lists/${listId}/books/${bookId}/position`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ direction, kind: "step" });
}

async function orderedBookIds(listId: string): Promise<string[]> {
  const items = await positionsOf(listId);
  return items.map((item) => item.bookId);
}

async function positionsOf(listId: string): Promise<Array<{ bookId: string; position: number }>> {
  const items = await prisma.bookListItem.findMany({
    orderBy: { position: "asc" },
    select: { bookId: true, position: true },
    where: { listId },
  });
  return items;
}

async function rankedBooksOf(accessToken: string, listId: string): Promise<RankedBook[]> {
  const res = await request(app.getHttpServer())
    .get(`/api/lists/${listId}`)
    .query({ sort: "position" })
    .set("Authorization", `Bearer ${accessToken}`)
    .expect(200);
  const items: RankedBook[] = res.body.books.items;
  return items.map(({ id, position }) => ({ id, position }));
}

function removeBook(accessToken: string, listId: string, bookId: string): request.Test {
  return request(app.getHttpServer())
    .delete(`/api/lists/${listId}/books/${bookId}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function removeBooks(accessToken: string, listId: string, bookIds: string[]): request.Test {
  return request(app.getHttpServer())
    .post(`/api/lists/${listId}/books/remove`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ bookIds });
}

async function removeForReturn(
  accessToken: string,
  listId: string,
  bookIds: string[],
): Promise<ReturnItem[]> {
  const res = await removeBooks(accessToken, listId, bookIds).expect(200);
  return RemoveBooksFromListResultSchema.parse(res.body).removedItems.map(
    ({ bookId, returnToken }) => ({ bookId, returnToken }),
  );
}

function returnBooks(accessToken: string, listId: string, items: ReturnItem[]): request.Test {
  return request(app.getHttpServer())
    .post(`/api/lists/${listId}/books/return`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ items });
}

async function returnMarkersOf(
  listId: string,
): Promise<Array<{ bookId: string; expiresAt: Date; position: number; tokenHash: string }>> {
  return prisma.listMembershipReturnMarker.findMany({
    orderBy: { position: "asc" },
    select: { bookId: true, expiresAt: true, position: true, tokenHash: true },
    where: { listId },
  });
}

async function seedItem(listId: string, bookId: string, position: number): Promise<void> {
  await prisma.bookListItem.create({ data: { bookId, listId, position } });
}

async function seedListOfFive(userId: string): Promise<ListOfFive> {
  const listId = await createList(userId);
  const books = {
    a: await createBook(userId, "A"),
    b: await createBook(userId, "B"),
    c: await createBook(userId, "C"),
    d: await createBook(userId, "D"),
    e: await createBook(userId, "E"),
  };
  await seedItem(listId, books.a, 1);
  await seedItem(listId, books.b, 2);
  await seedItem(listId, books.c, 3);
  await seedItem(listId, books.d, 4);
  await seedItem(listId, books.e, 5);
  return { books, listId };
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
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

describe("POST /api/lists/:listId/books", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/lists/${randomUUID()}/books`)
      .send({ bookIds: [randomUUID()] });

    expect(res.status).toBe(401);
  });

  it("returns 404 when the list does not exist", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(userId);

    const res = await addBooks(accessToken, MISSING_UUID, [bookId]);

    expect(res.status).toBe(404);
  });

  it("returns 404 for a list owned by another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const foreignListId = await createList(stranger.userId, "Secret");
    const bookId = await createBook(owner.userId);

    const res = await addBooks(owner.accessToken, foreignListId, [bookId]);

    expect(res.status).toBe(404);
  });

  it("returns 400 when bookIds is empty", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);

    const res = await addBooks(accessToken, listId, []);

    expect(res.status).toBe(400);
  });

  it("returns 400 when bookIds exceeds the maximum", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const tooMany = Array.from({ length: 101 }, () => randomUUID());

    const res = await addBooks(accessToken, listId, tooMany);

    expect(res.status).toBe(400);
  });

  it("appends owned books at the end preserving the selection order", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const first = await createBook(userId, "First");
    const second = await createBook(userId, "Second");
    const third = await createBook(userId, "Third");

    const res = await addBooks(accessToken, listId, [third, first, second]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: 3, bookCount: 3 });
    expect(await orderedBookIds(listId)).toEqual([third, first, second]);
    expect((await positionsOf(listId)).map((item) => item.position)).toEqual([1, 2, 3]);
  });

  it("appends after existing members without disturbing them", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const existing = await createBook(userId, "Existing");
    await seedItem(listId, existing, 1);
    const next = await createBook(userId, "Next");

    const res = await addBooks(accessToken, listId, [next]);

    expect(res.body).toEqual({ added: 1, bookCount: 2 });
    expect(await positionsOf(listId)).toEqual([
      { bookId: existing, position: 1 },
      { bookId: next, position: 2 },
    ]);
  });

  it("is idempotent for books that are already members", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const member = await createBook(userId, "Member");
    await seedItem(listId, member, 1);
    const fresh = await createBook(userId, "Fresh");

    const res = await addBooks(accessToken, listId, [member, fresh]);

    expect(res.body).toEqual({ added: 1, bookCount: 2 });
    expect(await positionsOf(listId)).toEqual([
      { bookId: member, position: 1 },
      { bookId: fresh, position: 2 },
    ]);
  });

  it("silently ignores book ids owned by another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const listId = await createList(owner.userId);
    const ownedBook = await createBook(owner.userId, "Owned");
    const foreignBook = await createBook(stranger.userId, "Foreign");

    const res = await addBooks(owner.accessToken, listId, [ownedBook, foreignBook]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: 1, bookCount: 1 });
    expect(await orderedBookIds(listId)).toEqual([ownedBook]);
  });

  it("silently ignores non-existent book ids", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const ownedBook = await createBook(userId);

    const res = await addBooks(accessToken, listId, [ownedBook, randomUUID()]);

    expect(res.body).toEqual({ added: 1, bookCount: 1 });
    expect(await orderedBookIds(listId)).toEqual([ownedBook]);
  });

  it("advances the list updatedAt after an add", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const bookId = await createBook(userId);
    const before = await stampOldUpdatedAt(listId);

    await addBooks(accessToken, listId, [bookId]).expect(200);

    const after = await updatedAtOf(listId);
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });

  it("leaves the list updatedAt untouched when every book is already a member", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const member = await createBook(userId, "Member");
    await seedItem(listId, member, 1);
    const before = await stampOldUpdatedAt(listId);

    const res = await addBooks(accessToken, listId, [member]);

    expect(res.body).toEqual({ added: 0, bookCount: 1 });
    const after = await updatedAtOf(listId);
    expect(after.getTime()).toBe(before.getTime());
  });
});

describe("DELETE /api/lists/:listId/books/:bookId", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer()).delete(
      `/api/lists/${randomUUID()}/books/${randomUUID()}`,
    );

    expect(res.status).toBe(401);
  });

  it("returns 404 for a list owned by another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const foreignListId = await createList(stranger.userId, "Secret");
    const foreignBook = await createBook(stranger.userId);
    await seedItem(foreignListId, foreignBook, 1);

    const res = await removeBook(owner.accessToken, foreignListId, foreignBook);

    expect(res.status).toBe(404);
  });

  it("returns 404 when the book is not a member of the list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const bookId = await createBook(userId);

    const res = await removeBook(accessToken, listId, bookId);

    expect(res.status).toBe(404);
  });

  it("removes the book and re-sequences remaining positions gaplessly", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    const c = await createBook(userId, "C");
    const d = await createBook(userId, "D");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);
    await seedItem(listId, c, 3);
    await seedItem(listId, d, 4);

    const res = await removeBook(accessToken, listId, b);

    expect(res.status).toBe(204);
    expect(await positionsOf(listId)).toEqual([
      { bookId: a, position: 1 },
      { bookId: c, position: 2 },
      { bookId: d, position: 3 },
    ]);
  });

  it("leaves the book and its membership in other lists untouched", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listA = await createList(userId, "List A");
    const listB = await createList(userId, "List B");
    const bookId = await createBook(userId);
    await seedItem(listA, bookId, 1);
    await seedItem(listB, bookId, 1);

    await removeBook(accessToken, listA, bookId).expect(204);

    expect(await orderedBookIds(listA)).toEqual([]);
    expect(await orderedBookIds(listB)).toEqual([bookId]);
    expect(await prisma.book.findUnique({ where: { id: bookId } })).not.toBeNull();
  });

  it("advances the list updatedAt after a removal", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const bookId = await createBook(userId);
    await seedItem(listId, bookId, 1);
    const before = await stampOldUpdatedAt(listId);

    await removeBook(accessToken, listId, bookId).expect(204);

    const after = await updatedAtOf(listId);
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });
});

describe("PATCH /api/lists/:listId/books/:bookId/position", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/lists/${randomUUID()}/books/${randomUUID()}/position`)
      .send({ direction: "up", kind: "step" });

    expect(res.status).toBe(401);
  });

  it("returns 400 for an invalid direction", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const bookId = await createBook(userId);
    await seedItem(listId, bookId, 1);

    const res = await request(app.getHttpServer())
      .patch(`/api/lists/${listId}/books/${bookId}/position`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ direction: "sideways", kind: "step" });

    expect(res.status).toBe(400);
  });

  it("returns 404 for a list owned by another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const foreignListId = await createList(stranger.userId, "Secret");
    const foreignBook = await createBook(stranger.userId);
    await seedItem(foreignListId, foreignBook, 1);

    const res = await moveBook(owner.accessToken, foreignListId, foreignBook, "up");

    expect(res.status).toBe(404);
  });

  it("returns 404 when the book is not a member of the list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const bookId = await createBook(userId);

    const res = await moveBook(accessToken, listId, bookId, "up");

    expect(res.status).toBe(404);
  });

  it("moves a book up by swapping it with its predecessor", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    const c = await createBook(userId, "C");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);
    await seedItem(listId, c, 3);

    const res = await moveBook(accessToken, listId, b, "up");

    expect(res.status).toBe(204);
    expect(await positionsOf(listId)).toEqual([
      { bookId: b, position: 1 },
      { bookId: a, position: 2 },
      { bookId: c, position: 3 },
    ]);
  });

  it("moves a book down by swapping it with its successor", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    const c = await createBook(userId, "C");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);
    await seedItem(listId, c, 3);

    const res = await moveBook(accessToken, listId, b, "down");

    expect(res.status).toBe(204);
    expect(await positionsOf(listId)).toEqual([
      { bookId: a, position: 1 },
      { bookId: c, position: 2 },
      { bookId: b, position: 3 },
    ]);
  });

  it("returns 400 when moving the first book up", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);

    const res = await moveBook(accessToken, listId, a, "up");

    expect(res.status).toBe(400);
    expect(await positionsOf(listId)).toEqual([
      { bookId: a, position: 1 },
      { bookId: b, position: 2 },
    ]);
  });

  it("returns 400 when moving the last book down", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);

    const res = await moveBook(accessToken, listId, b, "down");

    expect(res.status).toBe(400);
    expect(await positionsOf(listId)).toEqual([
      { bookId: a, position: 1 },
      { bookId: b, position: 2 },
    ]);
  });

  it("advances the list updatedAt after a move", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const a = await createBook(userId, "A");
    const b = await createBook(userId, "B");
    await seedItem(listId, a, 1);
    await seedItem(listId, b, 2);
    const before = await stampOldUpdatedAt(listId);

    await moveBook(accessToken, listId, b, "up").expect(204);

    const after = await updatedAtOf(listId);
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });
});

describe("POST /api/lists/:listId/books restoring positions", () => {
  it("puts a removed book back at its old position when re-added with that position", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await removeBook(accessToken, listId, books.b).expect(204);

    const res = await addBooksWith(accessToken, listId, {
      bookIds: [books.b],
      positions: [{ bookId: books.b, position: 2 }],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: 1, bookCount: 5 });
    expect(await rankedBooksOf(accessToken, listId)).toEqual<RankedBook[]>([
      { id: books.a, position: 1 },
      { id: books.b, position: 2 },
      { id: books.c, position: 3 },
      { id: books.d, position: 4 },
      { id: books.e, position: 5 },
    ]);
  });

  it("stores gapless positions 1..n after restoring a book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await removeBook(accessToken, listId, books.b).expect(204);

    await addBooksWith(accessToken, listId, {
      bookIds: [books.b],
      positions: [{ bookId: books.b, position: 2 }],
    }).expect(200);

    expect(await positionsOf(listId)).toEqual([
      { bookId: books.a, position: 1 },
      { bookId: books.b, position: 2 },
      { bookId: books.c, position: 3 },
      { bookId: books.d, position: 4 },
      { bookId: books.e, position: 5 },
    ]);
  });

  it("appends a re-added book at the end when no positions are sent", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await removeBook(accessToken, listId, books.b).expect(204);

    const res = await addBooksWith(accessToken, listId, { bookIds: [books.b] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: 1, bookCount: 5 });
    expect(await rankedBooksOf(accessToken, listId)).toEqual<RankedBook[]>([
      { id: books.a, position: 1 },
      { id: books.c, position: 2 },
      { id: books.d, position: 3 },
      { id: books.e, position: 4 },
      { id: books.b, position: 5 },
    ]);
  });

  it("returns 400 when a positions entry names a book that is not in bookIds", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const added = await createBook(userId, "Added");
    const stray = await createBook(userId, "Stray");

    const res = await addBooksWith(accessToken, listId, {
      bookIds: [added],
      positions: [{ bookId: stray, position: 1 }],
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "positions.0.bookId" })]),
    );
  });

  it("returns 400 when two positions entries name the same book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const listId = await createList(userId);
    const added = await createBook(userId, "Added");

    const res = await addBooksWith(accessToken, listId, {
      bookIds: [added],
      positions: [
        { bookId: added, position: 1 },
        { bookId: added, position: 2 },
      ],
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "positions.1.bookId" })]),
    );
  });
});

describe("POST /api/lists/:listId/books/remove", () => {
  it("returns each removed book with its former position and a return token", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);

    const res = await removeBooks(accessToken, listId, [books.b, books.d]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      bookCount: 3,
      removed: 2,
      removedItems: [
        { bookId: books.b, position: 2, returnToken: expect.any(String) },
        { bookId: books.d, position: 4, returnToken: expect.any(String) },
      ],
      unchanged: [],
    });
  });

  it("issues a different return token for every removed book", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);

    const items = await removeForReturn(accessToken, listId, [books.b, books.d]);

    expect(new Set(items.map((item) => item.returnToken)).size).toBe(2);
  });

  it("drops repeated ids and keeps the order of their first appearance", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);

    const res = await removeBooks(accessToken, listId, [books.d, books.b, books.d]);

    expect(res.body).toMatchObject({
      removed: 2,
      removedItems: [
        { bookId: books.d, position: 4 },
        { bookId: books.b, position: 2 },
      ],
      unchanged: [],
    });
  });

  it("reports an owned book that is not in the list as already absent", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const outsider = await createBook(userId, "Outsider");

    const res = await removeBooks(accessToken, listId, [outsider]);

    expect(res.body).toEqual({
      bookCount: 5,
      removed: 0,
      removedItems: [],
      unchanged: [{ bookId: outsider, reason: "already_absent" }],
    });
  });

  it("reports another reader's book and a missing id as unavailable", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const foreign = await createBook(stranger.userId, "Foreign");

    const res = await removeBooks(accessToken, listId, [foreign, MISSING_UUID]);

    expect(res.body.unchanged).toEqual([
      { bookId: foreign, reason: "unavailable" },
      { bookId: MISSING_UUID, reason: "unavailable" },
    ]);
  });

  it("reports a trashed book as unavailable and leaves its membership in place", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await prisma.book.update({ data: TRASH_RETENTION.stamp(), where: { id: books.c } });

    const res = await removeBooks(accessToken, listId, [books.c]);

    expect(res.body.unchanged).toEqual([{ bookId: books.c, reason: "unavailable" }]);
    expect(await orderedBookIds(listId)).toContain(books.c);
  });

  it("stores one marker per removed book holding the sha256 of its token", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);

    const items = await removeForReturn(accessToken, listId, [books.b, books.d]);
    const tokenOf = new Map(items.map((item) => [item.bookId, item.returnToken]));

    expect(await returnMarkersOf(listId)).toEqual([
      {
        bookId: books.b,
        expiresAt: expect.any(Date),
        position: 2,
        tokenHash: sha256Hex(tokenOf.get(books.b) ?? ""),
      },
      {
        bookId: books.d,
        expiresAt: expect.any(Date),
        position: 4,
        tokenHash: sha256Hex(tokenOf.get(books.d) ?? ""),
      },
    ]);
  });

  it("expires the marker twenty-four hours after the removal", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const before = new Date();

    await removeBooks(accessToken, listId, [books.c]).expect(200);
    const after = new Date();

    const expiries = (await returnMarkersOf(listId)).map((marker) => marker.expiresAt);
    expect(expiries).toHaveLength(1);
    expect(
      expiries.every(
        (expiresAt) =>
          !isBefore(expiresAt, addHours(before, 24)) && !isAfter(expiresAt, addHours(after, 24)),
      ),
    ).toBe(true);
  });

  it("overwrites the marker when the same book is removed again", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await removeForReturn(accessToken, listId, [books.c]);
    await seedItem(listId, books.c, 5);

    const [latest] = await removeForReturn(accessToken, listId, [books.c]);

    expect(await returnMarkersOf(listId)).toEqual([
      {
        bookId: books.c,
        expiresAt: expect.any(Date),
        position: 5,
        tokenHash: sha256Hex(latest?.returnToken ?? ""),
      },
    ]);
  });

  it("stores no marker when nothing was removed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const outsider = await createBook(userId, "Outsider");

    await removeBooks(accessToken, listId, [outsider]).expect(200);

    expect(await returnMarkersOf(listId)).toEqual([]);
  });
});

describe("POST /api/lists/:listId/books/return", () => {
  async function seedFullListWithOneRemoved(
    accessToken: string,
    userId: string,
  ): Promise<{ filler: string; items: ReturnItem[]; listId: string; removedBookId: string }> {
    const listId = await createList(userId, "Full shelf");
    const bookIds = Array.from({ length: LIST_LIMITS.reorderMax }, () => randomUUID());
    await prisma.book.createMany({
      data: bookIds.map((id, index) => ({
        firstAuthorName: "",
        id,
        readingStatus: "not_started",
        title: `Shelf ${String(index)}`,
        userId,
      })),
    });
    await prisma.bookListItem.createMany({
      data: bookIds.map((bookId, index) => ({ bookId, listId, position: index + 1 })),
    });
    const removedBookId = bookIds.at(0) ?? "";
    const items = await removeForReturn(accessToken, listId, [removedBookId]);
    const filler = await createBook(userId, "Filler");
    await seedItem(listId, filler, LIST_LIMITS.reorderMax);
    return { filler, items, listId, removedBookId };
  }

  it("puts a removed book back at its former position", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      alreadyPresent: [],
      bookCount: 5,
      rejected: [],
      returned: [{ bookId: books.c, position: 3 }],
    });
    expect(await orderedBookIds(listId)).toEqual([books.a, books.b, books.c, books.d, books.e]);
  });

  it("clamps the former position to the end of a list that shrank meanwhile", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.e]);
    await removeBooks(accessToken, listId, [books.a, books.b]).expect(200);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body.returned).toEqual([{ bookId: books.e, position: 3 }]);
    expect(await positionsOf(listId)).toEqual([
      { bookId: books.c, position: 1 },
      { bookId: books.d, position: 2 },
      { bookId: books.e, position: 3 },
    ]);
  });

  it("returns two books removed together to both of their former positions", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.b, books.d]);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body.returned).toEqual([
      { bookId: books.b, position: 2 },
      { bookId: books.d, position: 4 },
    ]);
    expect(await orderedBookIds(listId)).toEqual([books.a, books.b, books.c, books.d, books.e]);
  });

  it("undoes separate removals one by one in reverse order", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const first = await removeForReturn(accessToken, listId, [books.b]);
    const second = await removeForReturn(accessToken, listId, [books.d]);

    const undoSecond = await returnBooks(accessToken, listId, second);
    const afterSecond = await orderedBookIds(listId);
    await returnBooks(accessToken, listId, first).expect(200);

    expect(undoSecond.body.returned).toEqual([{ bookId: books.d, position: 3 }]);
    expect(afterSecond).toEqual([books.a, books.c, books.d, books.e]);
    expect(await orderedBookIds(listId)).toEqual([books.a, books.b, books.c, books.d, books.e]);
  });

  it("rejects the token of an earlier removal as stale once the book was removed again", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const earlier = await removeForReturn(accessToken, listId, [books.c]);
    await addBooks(accessToken, listId, [books.c]).expect(200);
    await removeForReturn(accessToken, listId, [books.c]);

    const res = await returnBooks(accessToken, listId, earlier);

    expect(res.body).toEqual({
      alreadyPresent: [],
      bookCount: 4,
      rejected: [{ bookId: books.c, reason: "stale" }],
      returned: [],
    });
  });

  it("reports a second return as already present and leaves the book where it now sits", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await returnBooks(accessToken, listId, items).expect(200);
    await moveBook(accessToken, listId, books.c, "up").expect(204);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body).toEqual({
      alreadyPresent: [{ bookId: books.c }],
      bookCount: 5,
      rejected: [],
      returned: [],
    });
    expect(await orderedBookIds(listId)).toEqual([books.a, books.c, books.b, books.d, books.e]);
  });

  it("rejects an expired token and drops its marker", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await prisma.listMembershipReturnMarker.updateMany({
      data: { expiresAt: subHours(new Date(), 1) },
      where: { listId },
    });

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body.rejected).toEqual([{ bookId: books.c, reason: "expired" }]);
    expect(await returnMarkersOf(listId)).toEqual([]);
  });

  it("rejects a token whose marker is gone as consumed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await prisma.listMembershipReturnMarker.updateMany({
      data: { expiresAt: subHours(new Date(), 1) },
      where: { listId },
    });
    await returnBooks(accessToken, listId, items).expect(200);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body.rejected).toEqual([{ bookId: books.c, reason: "consumed" }]);
  });

  it("reports a book re-added through the add endpoint as already present", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await addBooks(accessToken, listId, [books.c]).expect(200);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body).toMatchObject({
      alreadyPresent: [{ bookId: books.c }],
      rejected: [],
      returned: [],
    });
  });

  it("clears the marker when the book is added back through the add endpoint", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    await removeForReturn(accessToken, listId, [books.c]);

    await addBooks(accessToken, listId, [books.c]).expect(200);

    expect(await returnMarkersOf(listId)).toEqual([]);
  });

  it("returns a book to its former position when the list holds exactly the reorder bound", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { items, listId, removedBookId } = await seedFullListWithOneRemoved(accessToken, userId);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      alreadyPresent: [],
      bookCount: LIST_LIMITS.reorderMax + 1,
      rejected: [],
      returned: [{ bookId: removedBookId, position: 1 }],
    });
  });

  it("appends a returned book at the end and consumes its marker when the list is above the reorder bound", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { items, listId, removedBookId } = await seedFullListWithOneRemoved(accessToken, userId);
    const extra = await createBook(userId, "Extra");
    await seedItem(listId, extra, LIST_LIMITS.reorderMax + 1);

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      alreadyPresent: [],
      bookCount: LIST_LIMITS.reorderMax + 2,
      rejected: [],
      returned: [{ bookId: removedBookId, position: LIST_LIMITS.reorderMax + 2 }],
    });
    expect((await orderedBookIds(listId)).at(-1)).toBe(removedBookId);
    expect(await returnMarkersOf(listId)).toEqual([]);
  });

  it("rejects another reader's book as unavailable", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const foreign = await createBook(stranger.userId, "Foreign");

    const res = await returnBooks(accessToken, listId, [
      { bookId: foreign, returnToken: "token-of-nobody" },
    ]);

    expect(res.body.rejected).toEqual([{ bookId: foreign, reason: "unavailable" }]);
  });

  it("rejects a book trashed since its removal as unavailable", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await prisma.book.update({ data: TRASH_RETENTION.stamp(), where: { id: books.c } });

    const res = await returnBooks(accessToken, listId, items);

    expect(res.body.rejected).toEqual([{ bookId: books.c, reason: "unavailable" }]);
  });

  it("returns 404 for a list moved to the trash", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);
    await prisma.bookList.update({ data: TRASH_RETENTION.stamp(), where: { id: listId } });

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(404);
  });

  it("returns 404 for another reader's list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);
    const items = await removeForReturn(accessToken, listId, [books.c]);

    const res = await returnBooks(stranger.accessToken, listId, items);

    expect(res.status).toBe(404);
    expect(await orderedBookIds(listId)).not.toContain(books.c);
  });

  it("returns 400 when the same book appears twice", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { books, listId } = await seedListOfFive(userId);

    const res = await returnBooks(accessToken, listId, [
      { bookId: books.c, returnToken: "first" },
      { bookId: books.c, returnToken: "second" },
    ]);

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "items.1.bookId" })]),
    );
  });

  it("returns 400 for an empty item list", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);

    const res = await returnBooks(accessToken, listId, []);

    expect(res.status).toBe(400);
  });

  it("returns 400 for more than one hundred items", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const items = Array.from({ length: 101 }, () => ({
      bookId: randomUUID(),
      returnToken: "token",
    }));

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(400);
  });

  it("accepts exactly one hundred items", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { listId } = await seedListOfFive(userId);
    const items = Array.from({ length: 100 }, () => ({
      bookId: randomUUID(),
      returnToken: "token",
    }));

    const res = await returnBooks(accessToken, listId, items);

    expect(res.status).toBe(200);
  });
});
