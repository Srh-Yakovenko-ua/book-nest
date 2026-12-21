import type { INestApplication } from "@nestjs/common";

import {
  BOOK_EDIT_ERROR_CODES,
  type EditBookGuard,
  EditBookGuardSchema,
  READING_QUEUE_ERROR_CODES,
} from "@app/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { toIsoDate } from "../../../core/iso-date.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { patchGuardedBook } from "../../../test/patch-guarded-book.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { BooksModule } from "../books.module.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const RACE_ATTEMPTS = 5;
const TODAY = toIsoDate(new Date());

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

function createBook(accessToken: string, body: Record<string, unknown> = {}): request.Test {
  return request(app.getHttpServer())
    .post("/api/books")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ authors: [{ name: "Frank Herbert" }], title: "Dune", ...body });
}

function getBook(accessToken: string, bookId: string): request.Test {
  return request(app.getHttpServer())
    .get(`/api/books/${bookId}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function patchBook(
  accessToken: string,
  bookId: string,
  body: Record<string, unknown>,
): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/books/${bookId}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

async function readGuard(accessToken: string, bookId: string): Promise<EditBookGuard> {
  const details = await getBook(accessToken, bookId);
  return EditBookGuardSchema.parse(details.body.editGuard);
}

describe("PATCH /api/books/:id expected edit guard", () => {
  it("keeps a newer favorite and progress when a title is saved from an older guard", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken, {
      pagesCount: 300,
      readingProgress: { currentPage: 10 },
      readingStatus: "reading",
    });
    const { title } = await readGuard(accessToken, book.id);

    await patchBook(accessToken, book.id, { isFavorite: true }).expect(200);
    const progressed = await patchGuardedBook({
      accessToken,
      app,
      body: { readingProgress: { currentPage: 120 } },
      bookId: book.id,
    });
    expect(progressed.status).toBe(200);

    const saved = await patchBook(accessToken, book.id, {
      expectedEdit: { title },
      title: "Dune Messiah",
    });

    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      isFavorite: true,
      readingProgress: { currentPage: 120 },
      title: "Dune Messiah",
    });
  });

  it("returns 409 with the conflicting block and writes nothing when it changed meanwhile", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken);
    const guard = await readGuard(accessToken, book.id);
    await patchBook(accessToken, book.id, {
      expectedEdit: { title: guard.title },
      title: "Saved first",
    }).expect(200);

    const res = await patchBook(accessToken, book.id, {
      description: "Mine",
      expectedEdit: { description: guard.description, title: guard.title },
      title: "Saved second",
    });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: BOOK_EDIT_ERROR_CODES.conflict,
      details: { conflictKeys: ["title"] },
    });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored).toMatchObject({ description: null, title: "Saved first" });
  });

  it("accepts the original guard again once the value returned to what it was", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken);
    const guard = await readGuard(accessToken, book.id);
    for (const title of ["Changed", "Dune"]) {
      const res = await patchGuardedBook({ accessToken, app, body: { title }, bookId: book.id });
      expect(res.status).toBe(200);
    }

    await patchBook(accessToken, book.id, {
      expectedEdit: { title: guard.title },
      title: "Mine",
    }).expect(200);
  });

  it("returns 400 when a touched block has no expected value", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken);
    const guard = await readGuard(accessToken, book.id);

    const res = await patchBook(accessToken, book.id, {
      expectedEdit: { title: guard.title },
      isbn: null,
      title: "Mine",
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: BOOK_EDIT_ERROR_CODES.guardRequired,
      details: { missingKeys: ["isbn"] },
    });
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.title).toBe("Dune");
  });

  it("toggles both favorites without a guard", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken, { dedication: "For you" });

    await patchBook(accessToken, book.id, { isFavorite: true }).expect(200);
    const res = await patchBook(accessToken, book.id, { isFavoriteDedication: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isFavorite: true, isFavoriteDedication: true });
  });
});

describe("PATCH /api/books/:id decides from the current book", () => {
  it("rejects a page count below the current page and accepts it once the page is cleared", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken, {
      pagesCount: 300,
      readingProgress: { currentPage: 150 },
      readingStatus: "reading",
    });

    const rejected = await patchGuardedBook({
      accessToken,
      app,
      body: { pagesCount: 100 },
      bookId: book.id,
    });
    expect(rejected.status).toBe(400);

    const omitted = await patchGuardedBook({
      accessToken,
      app,
      body: { pagesCount: 100, readingProgress: { note: "Slow" } },
      bookId: book.id,
    });
    expect(omitted.status).toBe(400);

    const cleared = await patchGuardedBook({
      accessToken,
      app,
      body: { pagesCount: 100, readingProgress: { currentPage: null } },
      bookId: book.id,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ pagesCount: 100, readingProgress: { currentPage: null } });
  });

  it("removes the publisher on null and keeps it when the field is omitted", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken, { publisherName: "Vivat" });
    expect(book.publisher).toMatchObject({ name: "Vivat" });

    const omitted = await patchGuardedBook({
      accessToken,
      app,
      body: { title: "Dune Messiah" },
      bookId: book.id,
    });
    expect(omitted.body.publisher).toMatchObject({ name: "Vivat" });

    const cleared = await patchGuardedBook({
      accessToken,
      app,
      body: { publisherId: null },
      bookId: book.id,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.publisher).toBeNull();
  });

  it("never ends a loan created next to a favorite toggle", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    for (let attempt = 0; attempt < RACE_ATTEMPTS; attempt += 1) {
      const { body: book } = await createBook(accessToken, {
        ownershipStatus: "owned",
        title: `Dune ${attempt}`,
      });

      const [loan, favorite] = await Promise.all([
        request(app.getHttpServer())
          .post(`/api/books/${book.id}/loan`)
          .set("Authorization", `Bearer ${accessToken}`)
          .send({ direction: "lent", loanDate: TODAY, personName: "Olha" }),
        patchBook(accessToken, book.id, { isFavorite: true }),
      ]);
      expect([loan.status, favorite.status]).toEqual([200, 200]);

      const stored = await prisma.book.findUniqueOrThrow({
        include: { loans: { where: { status: "active" } } },
        where: { id: book.id },
      });
      expect(stored).toMatchObject({ isFavorite: true, ownershipStatus: "lent_to_someone" });
      expect(stored.loans).toHaveLength(1);
    }
  });

  it.each(["finished", "dnf"])("refuses to queue a %s book", async (readingStatus) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken, { readingStatus });

    const res = await patchGuardedBook({
      accessToken,
      app,
      body: { addToReadingQueue: true },
      bookId: book.id,
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe(READING_QUEUE_ERROR_CODES.CLOSED_STATUS);
    const stored = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(stored.queuePosition).toBeNull();
  });
});

describe("implicit authors of a failed book save", () => {
  it("does not keep a new author when the book cannot be created", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();

    const res = await createBook(accessToken, { listIds: [MISSING_UUID] });

    expect(res.status).toBe(404);
    expect(await prisma.author.count({ where: { userId } })).toBe(0);
  });

  it("does not keep a new author when the book cannot be updated", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { body: book } = await createBook(accessToken);

    const res = await patchGuardedBook({
      accessToken,
      app,
      body: { authors: [{ name: "Ursula K. Le Guin" }], listIds: [MISSING_UUID] },
      bookId: book.id,
    });

    expect(res.status).toBe(404);
    const authors = await prisma.author.findMany({ select: { name: true }, where: { userId } });
    expect(authors).toEqual([{ name: "Frank Herbert" }]);
  });

  it("shares one new author between the book and its new series", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();

    const res = await createBook(accessToken, {
      bookType: "series_part",
      newSeries: { authors: [{ name: "Frank Herbert" }], name: "Dune" },
      partNumber: 1,
    });

    expect(res.status).toBe(201);
    expect(await prisma.author.count({ where: { userId } })).toBe(1);
  });
});
