import type { TrashItemView } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { subDays } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { BOOK_PURGE_QUEUE_NAME } from "../../books/domain/book-purge.js";
import { LIST_PURGE_QUEUE_NAME } from "../../lists/domain/list-purge.js";
import { ListsModule } from "../../lists/lists.module.js";
import { NOTE_PURGE_QUEUE_NAME } from "../../notes/domain/note-purge.js";
import { NotesModule } from "../../notes/notes.module.js";
import { QUOTE_PURGE_QUEUE_NAME } from "../../quotes/domain/quote-purge.js";
import { QuotesModule } from "../../quotes/quotes.module.js";
import { SERIES_PURGE_QUEUE_NAME } from "../../series/domain/series-purge.js";
import { SeriesModule } from "../../series/series.module.js";
import { TIMELINE_PURGE_QUEUE_NAME } from "../../timeline/domain/timeline-purge.js";
import { TimelineModule } from "../../timeline/timeline.module.js";
import { TrashModule } from "../trash.module.js";

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [
      AuthModule,
      TrashModule,
      ListsModule,
      SeriesModule,
      QuotesModule,
      NotesModule,
      BooksModule,
      TimelineModule,
    ],
    [
      { provide: getQueueToken(BOOK_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(TIMELINE_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(SERIES_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(LIST_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(QUOTE_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(NOTE_PURGE_QUEUE_NAME), useValue: queueStub },
    ],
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

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function trashOneOfEach(
  token: string,
): Promise<{ bookId: string; keeperId: string; seriesId: string }> {
  const keeper = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title: "Keeper",
  });
  expect(keeper.status).toBe(HttpStatus.CREATED);

  const book = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    bookType: "series_part",
    newSeries: { name: "Dune Chronicles" },
    ownershipStatus: "owned",
    partNumber: 1,
    title: "Dune",
  });
  expect(book.status).toBe(HttpStatus.CREATED);
  const seriesId = book.body.series.id;

  const list = await authed("post", "/api/lists", token).send({ name: "Autumn" });
  expect(list.status).toBe(HttpStatus.CREATED);
  const quote = await authed("post", `/api/books/${keeper.body.id}/quotes`, token).send({
    text: "Fear is the mind-killer",
  });
  expect(quote.status).toBe(HttpStatus.CREATED);
  const note = await authed("post", `/api/books/${keeper.body.id}/notes`, token).send({
    text: "A thought",
  });
  expect(note.status).toBe(HttpStatus.CREATED);

  await authed("delete", `/api/books/${keeper.body.id}/quotes/${quote.body.id}`, token).expect(
    HttpStatus.OK,
  );
  await authed("delete", `/api/notes/${note.body.id}`, token).expect(HttpStatus.OK);
  await authed("delete", `/api/lists/${list.body.id}`, token).expect(HttpStatus.OK);
  await authed("delete", `/api/series/${seriesId}`, token).expect(HttpStatus.OK);
  await authed("delete", `/api/books/${book.body.id}`, token).expect(HttpStatus.OK);

  return { bookId: book.body.id, keeperId: keeper.body.id, seriesId };
}

describe("GET /api/trash/summary", () => {
  it("counts every trashed entity type and reports the retention window", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await trashOneOfEach(accessToken);

    const res = await authed("get", "/api/trash/summary", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.retentionDays).toBe(TRASH_RETENTION.days);
    expect(res.body.countsByType).toEqual({
      book: 1,
      book_list: 1,
      character: 0,
      note: 1,
      quote: 1,
      series: 1,
      timeline: 0,
    });
    expect(res.body.totalCount).toBe(5);
  });

  it("reports an empty trash as zero", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await authed("get", "/api/trash/summary", accessToken);

    expect(res.body.totalCount).toBe(0);
    expect(Object.values(res.body.countsByType)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe("GET /api/trash", () => {
  it("returns every trashed entity newest first with its purge date", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await trashOneOfEach(accessToken);

    const res = await authed("get", "/api/trash", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totalCount).toBe(5);
    expect(res.body.items[0]).toMatchObject({ entityType: "book", id: bookId, title: "Dune" });
    expect(new Date(res.body.items[0].purgeAt)).toEqual(
      TRASH_RETENTION.stamp(new Date(res.body.items[0].deletedAt)).purgeAt,
    );
    expect(res.body.items.map((item: { entityType: string }) => item.entityType).sort()).toEqual([
      "book",
      "book_list",
      "note",
      "quote",
      "series",
    ]);
  });

  it("filters by entity type", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { keeperId } = await trashOneOfEach(accessToken);

    const res = await authed("get", "/api/trash?entityType=quote", accessToken);

    expect(res.body.totalCount).toBe(1);
    expect(res.body.items[0]).toMatchObject({
      context: "Keeper",
      entityType: "quote",
      parent: { id: keeperId, type: "book" },
      title: null,
    });
  });

  it("never serializes the raw text of a trashed note or quote", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await trashOneOfEach(accessToken);

    const res = await authed("get", "/api/trash", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totalCount).toBe(5);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("Fear is the mind-killer");
    expect(serialized).not.toContain("A thought");
  });

  it.each([
    { entityType: "book", title: "Dune" },
    { entityType: "book_list", title: "Autumn" },
    { entityType: "note", title: null },
    { entityType: "quote", title: null },
    { entityType: "series", title: "Dune Chronicles" },
  ])(
    "returns a fully shaped row when filtering by $entityType alone",
    async ({ entityType, title }) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      await trashOneOfEach(accessToken);

      const res = await authed("get", `/api/trash?entityType=${entityType}`, accessToken);

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.totalCount).toBe(1);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({ entityType, title });
      expect(res.body.items[0]).toHaveProperty("context");
      expect(res.body.items[0].deletedAt).toEqual(expect.any(String));
      expect(res.body.items[0].purgeAt).toEqual(expect.any(String));
    },
  );

  it("never leaks another user trash", async () => {
    const owner = await context.registerVerifyAndLogin();
    await trashOneOfEach(owner.accessToken);
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await authed("get", "/api/trash", stranger.accessToken);

    expect(res.body.totalCount).toBe(0);
    expect(res.body.items).toEqual([]);
  });
});

describe("trash feed and restorability agree", () => {
  it("hides a trashed child whose parent is also trashed, since it cannot be restored", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const book = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: "Frank Herbert" }],
      ownershipStatus: "owned",
      title: "Dead end",
    });
    const note = await authed("post", `/api/books/${book.body.id}/notes`, accessToken).send({
      text: "Dead end note",
    });

    await authed("delete", `/api/notes/${note.body.id}`, accessToken).expect(HttpStatus.OK);
    const withParentAlive = await authed("get", "/api/trash", accessToken);
    expect(
      withParentAlive.body.items.some((item: { id: string }) => item.id === note.body.id),
    ).toBe(true);

    await authed("delete", `/api/books/${book.body.id}`, accessToken).expect(HttpStatus.OK);

    const res = await authed("get", "/api/trash", accessToken);
    expect(res.body.items.some((item: { id: string }) => item.id === note.body.id)).toBe(false);
    expect(res.body.countsByType?.note ?? 0).toBe(0);

    const restore = await authed("post", `/api/notes/${note.body.id}/restore`, accessToken);
    expect(restore.status).toBe(HttpStatus.NOT_FOUND);
  });
});

async function createAndTrashBookNote(
  token: string,
  bookId: string,
  body: { isSpoiler?: boolean; text: string; title?: string },
): Promise<string> {
  const note = await authed("post", `/api/books/${bookId}/notes`, token).send(body);
  expect(note.status).toBe(HttpStatus.CREATED);
  await authed("delete", `/api/notes/${note.body.id}`, token).expect(HttpStatus.OK);
  return note.body.id;
}

async function createOwnedBook(token: string, title: string): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function trashBookWithNoteAndQuote(
  token: string,
): Promise<{ bookId: string; noteId: string; quoteId: string }> {
  const bookId = await createOwnedBook(token, "Parent");
  const quote = await authed("post", `/api/books/${bookId}/quotes`, token).send({
    text: "Child quote",
  });
  expect(quote.status).toBe(HttpStatus.CREATED);
  await authed("delete", `/api/books/${bookId}/quotes/${quote.body.id}`, token).expect(
    HttpStatus.OK,
  );
  const noteId = await createAndTrashBookNote(token, bookId, { text: "Child note" });
  await authed("delete", `/api/books/${bookId}`, token).expect(HttpStatus.OK);
  return { bookId, noteId, quoteId: quote.body.id };
}

describe("GET /api/trash row privacy and parents", () => {
  it("shows a note's own title only when it is neither a spoiler nor blank", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createOwnedBook(accessToken, "Keeper");
    const titledId = await createAndTrashBookNote(accessToken, bookId, {
      text: "Titled body",
      title: "Visible heading",
    });
    const spoilerId = await createAndTrashBookNote(accessToken, bookId, {
      isSpoiler: true,
      text: "Spoiler body",
      title: "Secret heading",
    });
    const blankId = await createAndTrashBookNote(accessToken, bookId, {
      text: "Blank body",
      title: "   ",
    });

    const res = await authed("get", "/api/trash?entityType=note", accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    const items: TrashItemView[] = res.body.items;
    expect(Object.fromEntries(items.map((item) => [item.id, item.title]))).toEqual({
      [blankId]: null,
      [spoilerId]: null,
      [titledId]: "Visible heading",
    });
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("Secret heading");
    expect(serialized).not.toContain("Titled body");
    expect(serialized).not.toContain("Spoiler body");
    expect(serialized).not.toContain("Blank body");
  });

  it("points a trashed note at its active owned book as context and parent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createOwnedBook(accessToken, "Keeper");
    const noteId = await createAndTrashBookNote(accessToken, bookId, { text: "Margin" });

    const res = await authed("get", "/api/trash?entityType=note", accessToken);

    expect(res.body.items).toEqual([
      expect.objectContaining({
        context: "Keeper",
        id: noteId,
        parent: { id: bookId, type: "book" },
      }),
    ]);
  });

  it("reports no parent for trashed books, lists and series", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await trashOneOfEach(accessToken);

    const res = await authed("get", "/api/trash", accessToken);

    const items: TrashItemView[] = res.body.items;
    const topLevel = items.filter((item) =>
      ["book", "book_list", "series"].includes(item.entityType),
    );
    expect(topLevel.map((item) => item.entityType).sort()).toEqual(["book", "book_list", "series"]);
    expect(topLevel.map((item) => item.parent)).toEqual([null, null, null]);
  });

  it("orders rows by deletion time, then entity type, then id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await trashOneOfEach(accessToken);
    const winter = await authed("post", "/api/lists", accessToken).send({ name: "Winter" });
    expect(winter.status).toBe(HttpStatus.CREATED);
    await authed("delete", `/api/lists/${winter.body.id}`, accessToken).expect(HttpStatus.OK);
    const now = new Date();
    const earlier = TRASH_RETENTION.stamp(subDays(now, 2));
    const later = TRASH_RETENTION.stamp(subDays(now, 1));
    const trashed = { deletedAt: { not: null } };
    await prisma.book.updateMany({ data: earlier, where: trashed });
    await prisma.bookList.updateMany({ data: earlier, where: trashed });
    await prisma.series.updateMany({ data: earlier, where: trashed });
    await prisma.note.updateMany({ data: later, where: trashed });
    await prisma.quote.updateMany({ data: later, where: trashed });

    const res = await authed("get", "/api/trash", accessToken);

    const items: TrashItemView[] = res.body.items;
    expect(items.map((item) => item.entityType)).toEqual([
      "note",
      "quote",
      "book",
      "book_list",
      "book_list",
      "series",
    ]);
    const listIds = items.filter((item) => item.entityType === "book_list").map((item) => item.id);
    expect(listIds).toEqual([...listIds].sort());
  });
});

describe("trashed children of a trashed parent", () => {
  it("hides the note and quote of a trashed book from the list", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await trashBookWithNoteAndQuote(accessToken);

    const res = await authed("get", "/api/trash", accessToken);

    expect(res.body.totalCount).toBe(1);
    expect(res.body.items.map((item: TrashItemView) => item.id)).toEqual([bookId]);
  });

  it("leaves the note and quote of a trashed book out of the summary counts", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await trashBookWithNoteAndQuote(accessToken);

    const res = await authed("get", "/api/trash/summary", accessToken);

    expect(res.body.totalCount).toBe(1);
    expect(res.body.countsByType).toMatchObject({ book: 1, note: 0, quote: 0 });
  });

  it("lists the note and quote again as separate trashed rows once the book is restored", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, noteId, quoteId } = await trashBookWithNoteAndQuote(accessToken);

    await authed("post", `/api/books/${bookId}/restore`, accessToken).expect(HttpStatus.CREATED);

    const list = await authed("get", "/api/trash", accessToken);
    const items: TrashItemView[] = list.body.items;
    expect(items.map((item) => item.id).sort()).toEqual([noteId, quoteId].sort());
    for (const item of items) {
      expect(item).toMatchObject({ context: "Parent", parent: { id: bookId, type: "book" } });
    }
    const summary = await authed("get", "/api/trash/summary", accessToken);
    expect(summary.body.countsByType).toMatchObject({ book: 0, note: 1, quote: 1 });
    expect(summary.body.totalCount).toBe(2);
  });

  it("hides a series note while its series is trashed and shows it again after the series is restored", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const book = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: "Frank Herbert" }],
      bookType: "series_part",
      newSeries: { name: "Saga" },
      ownershipStatus: "owned",
      partNumber: 1,
      title: "Saga one",
    });
    expect(book.status).toBe(HttpStatus.CREATED);
    const seriesId: string = book.body.series.id;
    const note = await authed("post", `/api/series/${seriesId}/notes`, accessToken).send({
      text: "Series thought",
    });
    expect(note.status).toBe(HttpStatus.CREATED);
    await authed("delete", `/api/notes/${note.body.id}`, accessToken).expect(HttpStatus.OK);
    await authed("delete", `/api/series/${seriesId}`, accessToken).expect(HttpStatus.OK);

    const hidden = await authed("get", "/api/trash/summary", accessToken);
    expect(hidden.body.countsByType).toMatchObject({ note: 0, series: 1 });

    await authed("post", `/api/series/${seriesId}/restore`, accessToken).expect(HttpStatus.CREATED);

    const res = await authed("get", "/api/trash", accessToken);
    expect(res.body.items).toEqual([
      expect.objectContaining({
        context: "Saga",
        entityType: "note",
        id: note.body.id,
        parent: { id: seriesId, type: "series" },
      }),
    ]);
  });
});

async function trashTimelineOfBook(token: string, bookId: string, name: string): Promise<string> {
  const timeline = await authed("post", `/api/books/${bookId}/timelines`, token).send({ name });
  expect(timeline.status).toBe(HttpStatus.CREATED);
  await authed("delete", `/api/timelines/${timeline.body.id}`, token).expect(HttpStatus.OK);
  return timeline.body.id;
}

describe("trashed timeline rows", () => {
  it("points a trashed timeline at its book as context and parent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createOwnedBook(accessToken, "Chronicle");
    const timelineId = await trashTimelineOfBook(accessToken, bookId, "Side plot");

    const res = await authed("get", "/api/trash?entityType=timeline", accessToken);

    expect(res.body.items).toEqual([
      expect.objectContaining({
        context: "Chronicle",
        entityType: "timeline",
        id: timelineId,
        parent: { id: bookId, type: "book" },
        title: "Side plot",
      }),
    ]);
  });

  it("hides a trashed timeline from the list and the summary while its book is trashed", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createOwnedBook(accessToken, "Chronicle");
    await trashTimelineOfBook(accessToken, bookId, "Side plot");
    await authed("delete", `/api/books/${bookId}`, accessToken).expect(HttpStatus.OK);

    const list = await authed("get", "/api/trash", accessToken);
    const summary = await authed("get", "/api/trash/summary", accessToken);

    expect(list.body.items.map((item: TrashItemView) => item.id)).toEqual([bookId]);
    expect(summary.body.countsByType).toMatchObject({ book: 1, timeline: 0 });
  });
});
