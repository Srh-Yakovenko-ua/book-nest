import type { INestApplication } from "@nestjs/common";

import { QUOTE_CREATE_ERROR_CODES } from "@app/shared";
import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { addMinutes, subDays, subHours, subMinutes } from "date-fns";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";
import type { QuoteLifecycleService } from "../application/quote-lifecycle.service.js";
import type { QuotePurgeReconciler } from "../application/quote-purge.reconciler.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { QUOTE_PURGE_QUEUE_NAME } from "../domain/quote-purge.js";
import { QuotesModule } from "../quotes.module.js";

type CreateIntent = { id: string; issuedAt: string };

const QUOTE_TEXT = "Fear is the mind-killer";

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let lifecycleService: QuoteLifecycleService;
let reconciler: QuotePurgeReconciler;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, QuotesModule],
    [{ provide: getQueueToken(QUOTE_PURGE_QUEUE_NAME), useValue: queueStub }],
  );
  app = context.app;
  prisma = app.get(PrismaService);
  const lifecycleModule = await import("../application/quote-lifecycle.service.js");
  const reconcilerModule = await import("../application/quote-purge.reconciler.js");
  lifecycleService = app.get(lifecycleModule.QuoteLifecycleService);
  reconciler = app.get(reconcilerModule.QuotePurgeReconciler);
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

function authed(method: "delete" | "get" | "post", path: string, token: string): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, body: Record<string, unknown> = {}): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title: "Dune",
    ...body,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

function createIntent(issuedAt: Date = new Date()): CreateIntent {
  return { id: randomUUID(), issuedAt: issuedAt.toISOString() };
}

function intentStatus(token: string, bookId: string, intentId: string): request.Test {
  return authed("get", `/api/books/${bookId}/quotes/create-intents/${intentId}`, token);
}

function postQuote(
  token: string,
  bookId: string,
  body: Record<string, unknown> = {},
): request.Test {
  return authed("post", `/api/books/${bookId}/quotes`, token).send({ text: QUOTE_TEXT, ...body });
}

async function purgeQuote(quoteId: string, userId: string): Promise<void> {
  await prisma.quote.update({
    data: TRASH_RETENTION.stamp(subDays(new Date(), TRASH_RETENTION.days + 1)),
    where: { id: quoteId },
  });
  await lifecycleService.purge({ quoteId, userId });
}

describe("POST /api/books/:bookId/quotes with a create intent", () => {
  it("returns the same quote when the submission is repeated", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();

    const first = await postQuote(accessToken, bookId, { createIntent: intent });
    const second = await postQuote(accessToken, bookId, { createIntent: intent });

    expect(first.status).toBe(HttpStatus.CREATED);
    expect(second.status).toBe(HttpStatus.CREATED);
    expect(second.body).toEqual(first.body);
    expect(await prisma.quote.count()).toBe(1);
  });

  it("creates one quote for concurrent requests of one submission", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const body = { createIntent: createIntent() };

    const responses = await Promise.all([
      postQuote(accessToken, bookId, body),
      postQuote(accessToken, bookId, body),
      postQuote(accessToken, bookId, body),
    ]);

    expect(responses.map((res) => res.status)).toEqual([
      HttpStatus.CREATED,
      HttpStatus.CREATED,
      HttpStatus.CREATED,
    ]);
    expect(new Set(responses.map((res) => res.body.id)).size).toBe(1);
    expect(await prisma.quote.count()).toBe(1);
    expect(await prisma.quoteCreateReceipt.count()).toBe(1);
  });

  it("returns the current quote, not the one it first answered with", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    const first = await postQuote(accessToken, bookId, { createIntent: intent });
    await prisma.quote.update({ data: { isFavorite: true }, where: { id: first.body.id } });

    const replay = await postQuote(accessToken, bookId, { createIntent: intent });

    expect(replay.body).toMatchObject({ id: first.body.id, isFavorite: true });
  });

  it("treats equivalent spellings of one payload as the same submission", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();

    const first = await postQuote(accessToken, bookId, { createIntent: intent });
    const replay = await postQuote(accessToken, bookId.toUpperCase(), {
      chapter: "  ",
      comment: null,
      createIntent: intent,
      isFavorite: false,
      text: `  ${QUOTE_TEXT}  `,
    });

    expect(replay.status).toBe(HttpStatus.CREATED);
    expect(replay.body.id).toBe(first.body.id);
  });

  it("rejects the same intent with a changed payload", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });

    const changedText = await postQuote(accessToken, bookId, {
      createIntent: intent,
      text: "Another line",
    });
    const changedTime = await postQuote(accessToken, bookId, {
      createIntent: { ...intent, issuedAt: subMinutes(new Date(), 1).toISOString() },
    });

    for (const res of [changedText, changedTime]) {
      expect(res.status).toBe(HttpStatus.CONFLICT);
      expect(res.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentMismatch);
    }
    expect(await prisma.quote.count()).toBe(1);
  });

  it("rejects the same intent for another book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const otherBookId = await createBook(accessToken, { title: "Messiah" });
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });

    const res = await postQuote(accessToken, otherBookId, { createIntent: intent });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentMismatch);
    expect(await prisma.quote.count({ where: { bookId: otherBookId } })).toBe(0);
  });

  it.each([
    { issuedAt: () => subMinutes(subHours(new Date(), 24), 1), title: "older than 24 hours" },
    { issuedAt: () => addMinutes(new Date(), 6), title: "more than 5 minutes ahead" },
  ])("rejects an intent issued $title before any write", async ({ issuedAt }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await postQuote(accessToken, bookId, { createIntent: createIntent(issuedAt()) });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentExpired);
    expect(await prisma.quote.count()).toBe(0);
    expect(await prisma.quoteCreateReceipt.count()).toBe(0);
  });

  it("accepts an intent whose clock runs a little ahead", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await postQuote(accessToken, bookId, {
      createIntent: createIntent(addMinutes(new Date(), 4)),
    });

    expect(res.status).toBe(HttpStatus.CREATED);
  });

  it("rejects a malformed intent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await postQuote(accessToken, bookId, {
      createIntent: { id: "not-a-uuid", issuedAt: "yesterday" },
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("answers unavailable without the quote once it is in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    const created = await postQuote(accessToken, bookId, { createIntent: intent });
    await authed("delete", `/api/books/${bookId}/quotes/${created.body.id}`, accessToken);

    const replay = await postQuote(accessToken, bookId, { createIntent: intent });
    const status = await intentStatus(accessToken, bookId, intent.id);

    expect(replay.status).toBe(HttpStatus.CONFLICT);
    expect(replay.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentUnavailable);
    expect(replay.text).not.toContain(created.body.id);
    expect(replay.text).not.toContain(QUOTE_TEXT);
    expect(status.body).toEqual({ status: "unavailable" });
    expect(await prisma.quote.count()).toBe(1);
  });

  it("answers unavailable once the book is in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });
    await prisma.book.update({ data: TRASH_RETENTION.stamp(), where: { id: bookId } });

    const replay = await postQuote(accessToken, bookId, { createIntent: intent });
    const status = await intentStatus(accessToken, bookId, intent.id);

    expect(replay.status).toBe(HttpStatus.CONFLICT);
    expect(replay.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentUnavailable);
    expect(status.body).toEqual({ status: "unavailable" });
  });

  it("keeps only an anonymous marker after the quote is purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    const created = await postQuote(accessToken, bookId, { createIntent: intent });

    await purgeQuote(created.body.id, userId);

    expect(await prisma.quote.count()).toBe(0);
    expect(await prisma.quoteCreateReceipt.findFirstOrThrow()).toMatchObject({
      quoteId: null,
      targetDigest: null,
    });
    const replay = await postQuote(accessToken, bookId, { createIntent: intent });
    const status = await intentStatus(accessToken, bookId, intent.id);
    expect(replay.status).toBe(HttpStatus.CONFLICT);
    expect(replay.body.code).toBe(QUOTE_CREATE_ERROR_CODES.intentUnavailable);
    expect(status.body).toEqual({ status: "unavailable" });
  });

  it("keeps the digest when a purge finds a quote that is not overdue", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    const created = await postQuote(accessToken, bookId, { createIntent: intent });

    await lifecycleService.purge({ quoteId: created.body.id, userId });

    const replay = await postQuote(accessToken, bookId, { createIntent: intent });
    expect(replay.status).toBe(HttpStatus.CREATED);
    expect(replay.body.id).toBe(created.body.id);
  });

  it("leaves no receipt behind when the quote cannot be created", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, { pagesCount: 100 });
    const intent = createIntent();

    const beyondBook = await postQuote(accessToken, bookId, { createIntent: intent, page: 200 });
    const missingBook = await postQuote(accessToken, randomUUID(), { createIntent: intent });

    expect(beyondBook.status).toBe(HttpStatus.BAD_REQUEST);
    expect(missingBook.status).toBe(HttpStatus.NOT_FOUND);
    expect(await prisma.quoteCreateReceipt.count()).toBe(0);
    const corrected = await postQuote(accessToken, bookId, { createIntent: intent, page: 20 });
    expect(corrected.status).toBe(HttpStatus.CREATED);
  });

  it("creates a new quote on every request without an intent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const first = await postQuote(accessToken, bookId);
    const second = await postQuote(accessToken, bookId);

    expect(first.status).toBe(HttpStatus.CREATED);
    expect(second.status).toBe(HttpStatus.CREATED);
    expect(second.body.id).not.toBe(first.body.id);
    expect(await prisma.quoteCreateReceipt.count()).toBe(0);
  });

  it("lets two readers use the same intent id independently", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const intent = createIntent();
    const ownerBookId = await createBook(owner.accessToken);
    const strangerBookId = await createBook(stranger.accessToken);

    const own = await postQuote(owner.accessToken, ownerBookId, { createIntent: intent });
    const foreign = await postQuote(stranger.accessToken, strangerBookId, { createIntent: intent });

    expect(own.status).toBe(HttpStatus.CREATED);
    expect(foreign.status).toBe(HttpStatus.CREATED);
    expect(foreign.body.id).not.toBe(own.body.id);
  });
});

describe("GET /api/books/:bookId/quotes/create-intents/:intentId", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await request(app.getHttpServer()).get(
      `/api/books/${randomUUID()}/quotes/create-intents/${randomUUID()}`,
    );

    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it("returns the committed quote and never the digest", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    const created = await postQuote(accessToken, bookId, { createIntent: intent });
    const { targetDigest } = await prisma.quoteCreateReceipt.findFirstOrThrow();

    const res = await intentStatus(accessToken, bookId, intent.id);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({ quote: created.body, status: "committed" });
    expect(targetDigest).toEqual(expect.any(String));
    expect(res.text).not.toContain(targetDigest);
    expect(created.text).not.toContain(targetDigest);
  });

  it("reports an intent it has never seen as unknown", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await intentStatus(accessToken, bookId, randomUUID());

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({ status: "unknown" });
  });

  it("hides the quote when the intent is read through another book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const otherBookId = await createBook(accessToken, { title: "Messiah" });
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });

    const res = await intentStatus(accessToken, otherBookId, intent.id);

    expect(res.body).toEqual({ status: "unavailable" });
  });

  it("reports a receipt past its window as expired", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });
    await prisma.quoteCreateReceipt.updateMany({
      data: { expiresAt: subMinutes(new Date(), 1) },
    });

    const res = await intentStatus(accessToken, bookId, intent.id);

    expect(res.body).toEqual({ status: "expired" });
  });

  it("does not let another reader see the intent", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin();
    const bookId = await createBook(owner.accessToken);
    const intent = createIntent();
    await postQuote(owner.accessToken, bookId, { createIntent: intent });

    const res = await intentStatus(stranger.accessToken, bookId, intent.id);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({ status: "unknown" });
  });

  it("rejects a malformed intent id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await intentStatus(accessToken, bookId, "not-a-uuid");

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });
});

describe("quote create receipts cleanup", () => {
  it("removes expired receipts in batches and keeps the open ones with every quote", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const intent = createIntent();
    await postQuote(accessToken, bookId, { createIntent: intent });
    const expiredCount = TRASH_RETENTION.reconcileBatchSize + 1;
    await prisma.quoteCreateReceipt.createMany({
      data: Array.from({ length: expiredCount }, () => ({
        expiresAt: subMinutes(new Date(), 1),
        intentId: randomUUID(),
        userId,
      })),
    });

    await reconciler.sweep();

    const kept = await prisma.quoteCreateReceipt.findMany({ select: { intentId: true } });
    expect(kept).toEqual([{ intentId: intent.id }]);
    expect(await prisma.quote.count()).toBe(1);
  });
});
