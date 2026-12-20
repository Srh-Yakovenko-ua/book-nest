import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { subDays } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";
import type { TimelineLifecycleService } from "../application/timeline-lifecycle.service.js";
import type { TimelinePurgeReconciler } from "../application/timeline-purge.reconciler.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { TIMELINE_PURGE_QUEUE_NAME } from "../domain/timeline-purge.js";
import { TimelineModule } from "../timeline.module.js";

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

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let lifecycleService: TimelineLifecycleService;
let reconciler: TimelinePurgeReconciler;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, TimelineModule, BooksModule],
    [{ provide: getQueueToken(TIMELINE_PURGE_QUEUE_NAME), useValue: queueStub }],
  );
  app = context.app;
  prisma = app.get(PrismaService);
  const lifecycleModule = await import("../application/timeline-lifecycle.service.js");
  const reconcilerModule = await import("../application/timeline-purge.reconciler.js");
  lifecycleService = app.get(lifecycleModule.TimelineLifecycleService);
  reconciler = app.get(reconcilerModule.TimelinePurgeReconciler);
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

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function backdateDeletion(timelineId: string, days: number): Promise<void> {
  await prisma.bookTimeline.update({
    data: TRASH_RETENTION.stamp(subDays(new Date(), days)),
    where: { id: timelineId },
  });
}

async function createBookWithTimeline(
  token: string,
  name: string,
): Promise<{ bookId: string; timelineId: string }> {
  const book = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title: "Dune",
  });
  expect(book.status).toBe(HttpStatus.CREATED);
  const timeline = await authed("post", `/api/books/${book.body.id}/timelines`, token).send({
    name,
  });
  expect(timeline.status).toBe(HttpStatus.CREATED);
  return { bookId: book.body.id, timelineId: timeline.body.id };
}

describe("timeline trash", () => {
  it("moves the timeline to the trash and schedules its purge", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Side plot");

    const res = await authed("delete", `/api/timelines/${timelineId}`, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.timelineId).toBe(timelineId);
    expect(new Date(res.body.purgeAt)).toEqual(
      TRASH_RETENTION.stamp(new Date(res.body.deletedAt)).purgeAt,
    );
    expect(addCalls[0]).toMatchObject({
      data: { timelineId },
      opts: { delay: TRASH_RETENTION.purgeDelayMs, jobId: timelineId },
    });
  });

  it("hides the trashed timeline from the book listing and lists it in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Hidden line");

    await authed("delete", `/api/timelines/${timelineId}`, accessToken).expect(HttpStatus.OK);

    const listing = await authed("get", `/api/books/${bookId}/timelines`, accessToken);
    expect(listing.body.timelines.map((line: { id: string }) => line.id)).not.toContain(timelineId);

    const trash = await authed("get", "/api/timelines/trash", accessToken);
    expect(trash.body.totalCount).toBe(1);
    expect(trash.body.items[0]).toMatchObject({
      bookTitle: "Dune",
      id: timelineId,
      name: "Hidden line",
    });
  });

  it("keeps the events of a trashed timeline and brings them back on restore", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "With events");
    const event = await authed("post", `/api/books/${bookId}/timeline-events`, accessToken).send({
      timelineId,
      title: "The duel",
    });
    expect(event.status).toBe(HttpStatus.CREATED);

    await authed("delete", `/api/timelines/${timelineId}?strategy=delete`, accessToken).expect(
      HttpStatus.OK,
    );

    const hidden = await authed("get", `/api/books/${bookId}/timeline-events`, accessToken);
    expect(hidden.body.totalCount).toBe(0);
    expect(await prisma.bookTimelineEvent.count({ where: { timelineId } })).toBe(1);

    removeCalls.length = 0;
    await authed("post", `/api/timelines/${timelineId}/restore`, accessToken).expect(
      HttpStatus.NO_CONTENT,
    );
    expect(removeCalls).toEqual([timelineId]);

    const back = await authed("get", `/api/books/${bookId}/timeline-events`, accessToken);
    expect(back.body.totalCount).toBe(1);
  });

  it("returns 404 restoring a timeline that is not in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Active");

    const res = await authed("post", `/api/timelines/${timelineId}/restore`, accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("purges an overdue timeline with its events and keeps a fresh one", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const overdue = await createBookWithTimeline(accessToken, "Overdue");
    const fresh = await createBookWithTimeline(accessToken, "Fresh");
    await authed("post", `/api/books/${overdue.bookId}/timeline-events`, accessToken)
      .send({ timelineId: overdue.timelineId, title: "Doomed event" })
      .expect(HttpStatus.CREATED);

    await authed(
      "delete",
      `/api/timelines/${overdue.timelineId}?strategy=delete`,
      accessToken,
    ).expect(HttpStatus.OK);
    await authed("delete", `/api/timelines/${fresh.timelineId}`, accessToken).expect(HttpStatus.OK);
    await backdateDeletion(overdue.timelineId, TRASH_RETENTION.days + 1);

    await lifecycleService.purge({ timelineId: overdue.timelineId, userId });
    await lifecycleService.purge({ timelineId: fresh.timelineId, userId });

    expect(await prisma.bookTimeline.findUnique({ where: { id: overdue.timelineId } })).toBeNull();
    expect(
      await prisma.bookTimelineEvent.count({ where: { timelineId: overdue.timelineId } }),
    ).toBe(0);
    expect(
      await prisma.bookTimeline.findUnique({ where: { id: fresh.timelineId } }),
    ).not.toBeNull();
  });

  it("reconciles overdue timelines the delayed job never fired for", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Swept");

    await authed("delete", `/api/timelines/${timelineId}`, accessToken).expect(HttpStatus.OK);
    await backdateDeletion(timelineId, TRASH_RETENTION.days + 1);

    await reconciler.sweep();

    expect(await prisma.bookTimeline.findUnique({ where: { id: timelineId } })).toBeNull();
  });
});

describe("timeline names while trashed", () => {
  it("frees the name for a new timeline and returns 409 if the old one is restored", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Contested");

    await authed("delete", `/api/timelines/${timelineId}`, accessToken).expect(HttpStatus.OK);

    const recreated = await authed("post", `/api/books/${bookId}/timelines`, accessToken).send({
      name: "Contested",
    });
    expect(recreated.status).toBe(HttpStatus.CREATED);

    const res = await authed("post", `/api/timelines/${timelineId}/restore`, accessToken);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("timeline_duplicate_name");
  });
});

describe("timeline trash tenant isolation", () => {
  it("never leaks or restores another user trashed timeline", async () => {
    const owner = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(owner.accessToken, "Private");
    await authed("delete", `/api/timelines/${timelineId}`, owner.accessToken).expect(HttpStatus.OK);

    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const listing = await authed("get", "/api/timelines/trash", stranger.accessToken);
    expect(listing.body.totalCount).toBe(0);

    const restore = await authed(
      "post",
      `/api/timelines/${timelineId}/restore`,
      stranger.accessToken,
    );
    expect(restore.status).toBe(HttpStatus.NOT_FOUND);
    expect(
      await prisma.bookTimeline.findUniqueOrThrow({ where: { id: timelineId } }),
    ).toMatchObject({ deletedAt: expect.any(Date) });
  });
});

const MISSING_TIMELINE_ID = "99999999-9999-4999-8999-999999999999";

function restoreTimeline(token: string, timelineId: string): request.Test {
  return authed("post", `/api/timelines/${timelineId}/restore`, token);
}

async function trashTimeline(token: string, timelineId: string): Promise<string> {
  const res = await authed("delete", `/api/timelines/${timelineId}`, token);
  expect(res.status).toBe(HttpStatus.OK);
  return res.body.deletedAt;
}

describe("POST /api/timelines/:timelineId/restore with expectedDeletedAt", () => {
  it("restores the timeline deleted at exactly that time", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Stamped");
    const deletedAt = await trashTimeline(accessToken, timelineId);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.NO_CONTENT);
    const listing = await authed("get", `/api/books/${bookId}/timelines`, accessToken);
    expect(listing.body.timelines.map((line: { id: string }) => line.id)).toContain(timelineId);
  });

  it("answers a missing and a foreign timeline with the same 404 unavailable", async () => {
    const owner = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(owner.accessToken, "Private");
    const deletedAt = await trashTimeline(owner.accessToken, timelineId);
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const foreign = await restoreTimeline(stranger.accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });
    const missing = await restoreTimeline(stranger.accessToken, MISSING_TIMELINE_ID).query({
      expectedDeletedAt: deletedAt,
    });

    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreign.body.code).toBe("trash_restore_unavailable");
    expect(missing.status).toBe(HttpStatus.NOT_FOUND);
    expect({ code: missing.body.code, message: missing.body.message }).toEqual({
      code: foreign.body.code,
      message: foreign.body.message,
    });
  });

  it("returns 404 unavailable once the timeline has been purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Gone");
    const deletedAt = await trashTimeline(accessToken, timelineId);
    await backdateDeletion(timelineId, TRASH_RETENTION.days + 1);
    await lifecycleService.purge({ timelineId, userId });

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body.code).toBe("trash_restore_unavailable");
  });

  it("returns 409 already active when the timeline was restored in the meantime", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Twice");
    const deletedAt = await trashTimeline(accessToken, timelineId);
    await restoreTimeline(accessToken, timelineId).expect(HttpStatus.NO_CONTENT);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_already_active");
  });

  it("returns 409 stale and keeps the timeline trashed when it was deleted again later", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Again");
    const firstDeletedAt = await trashTimeline(accessToken, timelineId);
    await restoreTimeline(accessToken, timelineId).expect(HttpStatus.NO_CONTENT);
    const secondDeletedAt = await trashTimeline(accessToken, timelineId);
    expect(secondDeletedAt).not.toBe(firstDeletedAt);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: firstDeletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_stale");
    const trash = await authed("get", "/api/timelines/trash", accessToken);
    expect(trash.body.totalCount).toBe(1);
  });

  it("returns 409 parent inactive when the timeline's book is in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Orphaned");
    const deletedAt = await trashTimeline(accessToken, timelineId);
    await authed("delete", `/api/books/${bookId}`, accessToken).expect(HttpStatus.OK);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_parent_inactive");
  });

  it("rejects a malformed stamp with 400", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { timelineId } = await createBookWithTimeline(accessToken, "Malformed");
    await trashTimeline(accessToken, timelineId);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: "2026-13-45",
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("keeps the timeline_duplicate_name code when a stamped restore hits a taken name", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Contested");
    const deletedAt = await trashTimeline(accessToken, timelineId);
    await authed("post", `/api/books/${bookId}/timelines`, accessToken)
      .send({ name: "Contested" })
      .expect(HttpStatus.CREATED);

    const res = await restoreTimeline(accessToken, timelineId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("timeline_duplicate_name");
  });
});

describe("restoring a timeline whose events were moved away on delete", () => {
  it("brings the line back empty and leaves the moved events on the target", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, timelineId } = await createBookWithTimeline(accessToken, "Source");
    const target = await authed("post", `/api/books/${bookId}/timelines`, accessToken).send({
      name: "Target",
    });
    expect(target.status).toBe(HttpStatus.CREATED);
    await authed("post", `/api/books/${bookId}/timeline-events`, accessToken)
      .send({ timelineId, title: "The duel" })
      .expect(HttpStatus.CREATED);

    await authed("delete", `/api/timelines/${timelineId}`, accessToken)
      .query({ strategy: "move", targetTimelineId: target.body.id })
      .expect(HttpStatus.OK);
    await restoreTimeline(accessToken, timelineId).expect(HttpStatus.NO_CONTENT);

    const listing = await authed("get", `/api/books/${bookId}/timelines`, accessToken);
    expect(listing.body.timelines.map((line: { id: string }) => line.id)).toContain(timelineId);
    expect(await prisma.bookTimelineEvent.count({ where: { timelineId } })).toBe(0);
    expect(await prisma.bookTimelineEvent.count({ where: { timelineId: target.body.id } })).toBe(1);
  });
});
