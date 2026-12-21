import type { TimelineView } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { TimelineModule } from "../timeline.module.js";

const DEFAULT_TIMELINE_NAME = "Основна часова лінія";
const MISSING_ID = "99999999-9999-4999-8999-999999999999";

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, TimelineModule]);
  app = context.app;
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

async function createBook(token: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title: "Dune",
    ...overrides,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createTimeline(
  token: string,
  bookId: string,
  body: Record<string, unknown>,
): Promise<request.Response> {
  return authed("post", `/api/books/${bookId}/timelines`, token).send(body);
}

async function listTimelines(token: string, bookId: string): Promise<request.Response> {
  return authed("get", `/api/books/${bookId}/timelines`, token);
}

async function moveTimeline(
  token: string,
  bookId: string,
  timelineId: string,
  neighbours: { afterTimelineId?: string; beforeTimelineId?: string },
): Promise<request.Response> {
  const list = await listTimelines(token, bookId);
  const lines: TimelineView[] = list.body.timelines;
  const res = await authed("post", `/api/books/${bookId}/timelines/reorder`, token).send({
    ...neighbours,
    expectedUpdatedAt: lines.find((line) => line.id === timelineId)?.updatedAt,
    timelineId,
  });
  expect(res.status).toBe(HttpStatus.OK);
  return res;
}

function readOrder(res: request.Response): {
  distinctPositions: number;
  names: TimelineView["name"][];
} {
  const lines: TimelineView[] = res.body.timelines;
  return {
    distinctPositions: new Set(lines.map((line) => line.position)).size,
    names: lines.map((line) => line.name),
  };
}

describe("timeline lazy default", () => {
  it("returns a single default timeline for a fresh book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await listTimelines(accessToken, bookId);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.timelines).toHaveLength(1);
    expect(res.body.timelines[0]).toMatchObject({
      colorKey: "parchment",
      eventsCount: 0,
      isDefault: true,
      name: DEFAULT_TIMELINE_NAME,
      slot: 1,
    });
  });

  it("keeps exactly one default across repeated reads", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    await listTimelines(accessToken, bookId);
    const second = await listTimelines(accessToken, bookId);
    expect(second.body.timelines).toHaveLength(1);
    expect(
      second.body.timelines.filter((line: { isDefault: boolean }) => line.isDefault),
    ).toHaveLength(1);
  });
});

describe("timeline creation", () => {
  it("creates an additional non-default line after the default", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const created = await createTimeline(accessToken, bookId, {
      colorKey: "honey",
      description: "The heroine's past",
      name: "Flashbacks",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    expect(created.body).toMatchObject({
      colorKey: "honey",
      description: "The heroine's past",
      isDefault: false,
      name: "Flashbacks",
      slot: 2,
    });

    const list = await listTimelines(accessToken, bookId);
    expect(list.body.timelines).toHaveLength(2);
    expect(list.body.timelines[0].isDefault).toBe(true);
    expect(list.body.timelines[1].name).toBe("Flashbacks");
  });

  it("auto-picks the next unused palette color when none is supplied", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const first = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    expect(first.status).toBe(HttpStatus.CREATED);
    expect(first.body.colorKey).toBe("terracotta");

    const second = await createTimeline(accessToken, bookId, { name: "Future" });
    expect(second.body.colorKey).toBe("honey");

    const list = await listTimelines(accessToken, bookId);
    expect(list.body.timelines.map((line: { colorKey: string }) => line.colorKey)).toEqual([
      "parchment",
      "terracotta",
      "honey",
    ]);
  });

  it("skips a color already taken in the book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const taken = await createTimeline(accessToken, bookId, {
      colorKey: "terracotta",
      name: "Flashbacks",
    });
    expect(taken.body.colorKey).toBe("terracotta");

    const auto = await createTimeline(accessToken, bookId, { name: "Future" });
    expect(auto.body.colorKey).toBe("honey");
  });

  it("rejects a legacy color key", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await createTimeline(accessToken, bookId, { colorKey: "amber", name: "X" });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("rejects a duplicate name case-insensitively", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    await createTimeline(accessToken, bookId, { name: "Flashbacks" });

    const duplicate = await createTimeline(accessToken, bookId, { name: "flashbacks" });
    expect(duplicate.status).toBe(HttpStatus.CONFLICT);
    expect(duplicate.body.code).toBe("timeline_duplicate_name");
  });

  it("rejects an unknown color key", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await createTimeline(accessToken, bookId, { colorKey: "chartreuse", name: "X" });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("rejects a blank name", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);

    const res = await createTimeline(accessToken, bookId, { name: "   " });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });
});

describe("timeline update", () => {
  it("renames the default line and normalizes an empty description", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const list = await listTimelines(accessToken, bookId);
    const defaultId = list.body.timelines[0].id;

    const res = await authed("patch", `/api/timelines/${defaultId}`, accessToken).send({
      description: "   ",
      name: "Main story",
    });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toMatchObject({
      colorKey: "parchment",
      description: null,
      isDefault: true,
      name: "Main story",
    });
  });

  it("keeps the color when the update omits it and replaces it when supplied", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, {
      colorKey: "lavender",
      name: "Flashbacks",
    });

    const renamed = await authed("patch", `/api/timelines/${line.body.id}`, accessToken).send({
      name: "Memories",
    });
    expect(renamed.status).toBe(HttpStatus.OK);
    expect(renamed.body.colorKey).toBe("lavender");

    const recolored = await authed("patch", `/api/timelines/${line.body.id}`, accessToken).send({
      colorKey: "forest",
    });
    expect(recolored.status).toBe(HttpStatus.OK);
    expect(recolored.body.colorKey).toBe("forest");
  });

  it("rejects renaming into another line's name", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    const other = await createTimeline(accessToken, bookId, { name: "Future" });

    const res = await authed("patch", `/api/timelines/${other.body.id}`, accessToken).send({
      name: "flashbacks",
    });
    expect(res.status).toBe(HttpStatus.CONFLICT);
  });
});

describe("timeline default reassignment", () => {
  it("moves the default flag to another line, keeping exactly one default", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const list = await listTimelines(accessToken, bookId);
    const defaultId = list.body.timelines[0].id;
    const other = await createTimeline(accessToken, bookId, { name: "Flashbacks" });

    const res = await authed(
      "post",
      `/api/timelines/${other.body.id}/set-default`,
      accessToken,
    ).send({});
    expect(res.status).toBe(HttpStatus.OK);

    const defaults = res.body.timelines.filter((line: { isDefault: boolean }) => line.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(other.body.id);
    const previous = res.body.timelines.find((line: { id: string }) => line.id === defaultId);
    expect(previous.isDefault).toBe(false);
  });
});

describe("timeline reorder", () => {
  it("moves a line before another and rejects a stale token with 409", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const first = await createTimeline(accessToken, bookId, { name: "A" });
    const second = await createTimeline(accessToken, bookId, { name: "B" });

    const staleToken = second.body.updatedAt;
    const reorder = await authed(
      "post",
      `/api/books/${bookId}/timelines/reorder`,
      accessToken,
    ).send({
      beforeTimelineId: first.body.id,
      expectedUpdatedAt: second.body.updatedAt,
      timelineId: second.body.id,
    });
    expect(reorder.status).toBe(HttpStatus.OK);
    const names = reorder.body.timelines.map((line: { name: string }) => line.name);
    expect(names.indexOf("B")).toBeLessThan(names.indexOf("A"));
    const slotsByName = Object.fromEntries(
      reorder.body.timelines.map((line: { name: string; slot: number }) => [line.name, line.slot]),
    );
    expect(slotsByName).toMatchObject({ A: 3, B: 2 });

    const stale = await authed("post", `/api/books/${bookId}/timelines/reorder`, accessToken).send({
      beforeTimelineId: first.body.id,
      expectedUpdatedAt: staleToken,
      timelineId: second.body.id,
    });
    expect(stale.status).toBe(HttpStatus.CONFLICT);
    expect(stale.body.code).toBe("timeline_reorder_conflict");
  });

  it("keeps the requested order and distinct positions across two moves in a row", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });
    const lineC = await createTimeline(accessToken, bookId, { name: "C" });

    const firstMove = await moveTimeline(accessToken, bookId, lineC.body.id, {
      beforeTimelineId: lineB.body.id,
    });
    expect(readOrder(firstMove).names).toEqual([defaultLine.name, "A", "C", "B"]);

    const secondMove = readOrder(
      await moveTimeline(accessToken, bookId, lineB.body.id, { beforeTimelineId: lineC.body.id }),
    );
    expect(secondMove.names).toEqual([defaultLine.name, "A", "B", "C"]);
    expect(secondMove.distinctPositions).toBe(4);
  });

  it("moves a line down between its neighbour and the line that follows it", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });
    await createTimeline(accessToken, bookId, { name: "C" });

    const order = readOrder(
      await moveTimeline(accessToken, bookId, lineA.body.id, { afterTimelineId: lineB.body.id }),
    );
    expect(order.names).toEqual([defaultLine.name, "B", "A", "C"]);
    expect(order.distinctPositions).toBe(4);
  });

  it("moves a line to the first place and then to the last place", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });

    const movedFirst = readOrder(
      await moveTimeline(accessToken, bookId, lineB.body.id, { beforeTimelineId: defaultLine.id }),
    );
    expect(movedFirst.names).toEqual(["B", defaultLine.name, "A"]);
    expect(movedFirst.distinctPositions).toBe(3);

    const movedLast = readOrder(
      await moveTimeline(accessToken, bookId, lineB.body.id, { afterTimelineId: lineA.body.id }),
    );
    expect(movedLast.names).toEqual([defaultLine.name, "A", "B"]);
    expect(movedLast.distinctPositions).toBe(3);
  });

  it("inserts a line between two lines that already share a position", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });
    const lineC = await createTimeline(accessToken, bookId, { name: "C" });
    await app.get(PrismaService).bookTimeline.update({
      data: { position: lineA.body.position },
      where: { id: lineB.body.id },
    });
    const tied = readOrder(await listTimelines(accessToken, bookId));
    expect(tied.names).toEqual([defaultLine.name, "A", "B", "C"]);
    expect(tied.distinctPositions).toBe(3);

    const order = readOrder(
      await moveTimeline(accessToken, bookId, lineC.body.id, { beforeTimelineId: lineB.body.id }),
    );
    expect(order.names).toEqual([defaultLine.name, "A", "C", "B"]);
    expect(order.distinctPositions).toBe(4);
  });

  it("places a line between two adjacent neighbours", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    await createTimeline(accessToken, bookId, { name: "B" });
    const lineC = await createTimeline(accessToken, bookId, { name: "C" });

    const moved = await moveTimeline(accessToken, bookId, lineC.body.id, {
      afterTimelineId: defaultLine.id,
      beforeTimelineId: lineA.body.id,
    });
    expect(readOrder(moved).names).toEqual([defaultLine.name, "C", "A", "B"]);
  });

  it("ignores the moving line when it checks that the neighbours are adjacent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });

    const kept = await moveTimeline(accessToken, bookId, lineA.body.id, {
      afterTimelineId: defaultLine.id,
      beforeTimelineId: lineB.body.id,
    });
    expect(readOrder(kept).names).toEqual([defaultLine.name, "A", "B"]);
  });

  it("answers 409 and keeps the order when the neighbours are no longer adjacent", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const initial = await listTimelines(accessToken, bookId);
    const defaultLine: TimelineView = initial.body.timelines[0];
    const lineA = await createTimeline(accessToken, bookId, { name: "A" });
    const lineB = await createTimeline(accessToken, bookId, { name: "B" });
    const lineC = await createTimeline(accessToken, bookId, { name: "C" });

    for (const neighbours of [
      { afterTimelineId: defaultLine.id, beforeTimelineId: lineB.body.id },
      { afterTimelineId: lineB.body.id, beforeTimelineId: lineA.body.id },
    ]) {
      const refused = await authed(
        "post",
        `/api/books/${bookId}/timelines/reorder`,
        accessToken,
      ).send({
        ...neighbours,
        expectedUpdatedAt: lineC.body.updatedAt,
        timelineId: lineC.body.id,
      });
      expect(refused.status).toBe(HttpStatus.CONFLICT);
      expect(refused.body.code).toBe("timeline_reorder_conflict");
    }
    expect(readOrder(await listTimelines(accessToken, bookId)).names).toEqual([
      defaultLine.name,
      "A",
      "B",
      "C",
    ]);
  });
});

describe("timeline deletion", () => {
  it("trashes an empty non-default line directly", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, { name: "Flashbacks" });

    const res = await authed("delete", `/api/timelines/${line.body.id}`, accessToken);
    expect(res.status).toBe(HttpStatus.OK);
    const list = await listTimelines(accessToken, bookId);
    expect(list.body.timelines).toHaveLength(1);
  });

  it("refuses to delete the default line", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const list = await listTimelines(accessToken, bookId);
    const defaultId = list.body.timelines[0].id;

    const res = await authed("delete", `/api/timelines/${defaultId}`, accessToken);
    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("timeline_default_delete_forbidden");
  });

  it("requires a strategy for a line that has events", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    await authed("post", `/api/books/${bookId}/timeline-events`, accessToken).send({
      timelineId: line.body.id,
      title: "A memory",
    });

    const noStrategy = await authed("delete", `/api/timelines/${line.body.id}`, accessToken);
    expect(noStrategy.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(noStrategy.body.code).toBe("timeline_delete_strategy_required");
  });

  it("trashes a non-empty line together with its events", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    await authed("post", `/api/books/${bookId}/timeline-events`, accessToken).send({
      timelineId: line.body.id,
      title: "A memory",
    });

    const res = await authed(
      "delete",
      `/api/timelines/${line.body.id}?strategy=delete`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);

    const events = await authed("get", `/api/books/${bookId}/timeline-events`, accessToken);
    expect(events.body.totalCount).toBe(0);
  });

  it("moves events to another line before trashing", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const source = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    const target = await createTimeline(accessToken, bookId, { name: "Future" });
    const eventId = await createEventInTimeline(accessToken, bookId, source.body.id, "A memory");

    const res = await authed(
      "delete",
      `/api/timelines/${source.body.id}?strategy=move&targetTimelineId=${target.body.id}`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);

    const moved = await authed("get", `/api/timeline-events/${eventId}`, accessToken);
    expect(moved.status).toBe(HttpStatus.OK);
    expect(moved.body.timelineId).toBe(target.body.id);
  });
});

describe("timeline summary", () => {
  it("returns per-timeline and total event counts", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    await createEventInTimeline(accessToken, bookId, line.body.id, "One");
    await createEventInTimeline(accessToken, bookId, line.body.id, "Two");

    const res = await authed("get", `/api/books/${bookId}/timeline/summary`, accessToken);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totalEvents).toBe(2);
    const entry = res.body.timelines.find(
      (line2: { timelineId: string }) => line2.timelineId === line.body.id,
    );
    expect(entry.eventsCount).toBe(2);
  });
});

describe("timeline ownership", () => {
  it("hides another user's book and timelines", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const bookId = await createBook(owner.accessToken);
    const line = await createTimeline(owner.accessToken, bookId, { name: "Flashbacks" });

    const listAttempt = await listTimelines(intruder.accessToken, bookId);
    expect(listAttempt.status).toBe(HttpStatus.NOT_FOUND);

    const patchAttempt = await authed(
      "patch",
      `/api/timelines/${line.body.id}`,
      intruder.accessToken,
    ).send({ name: "Hijacked" });
    expect(patchAttempt.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 for a missing timeline", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const res = await authed("patch", `/api/timelines/${MISSING_ID}`, accessToken).send({
      name: "Nope",
    });
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

async function createEventInTimeline(
  token: string,
  bookId: string,
  timelineId: string,
  title: string,
): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/timeline-events`, token).send({
    timelineId,
    title,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

describe("timeline deletion with expectedEventCount", () => {
  it("returns 409 with the current count and keeps the line and its events when the count changed", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const source = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    const target = await createTimeline(accessToken, bookId, { name: "Future" });
    const eventId = await createEventInTimeline(accessToken, bookId, source.body.id, "One");
    await createEventInTimeline(accessToken, bookId, source.body.id, "Two");

    const res = await authed("delete", `/api/timelines/${source.body.id}`, accessToken).query({
      expectedEventCount: 1,
      strategy: "move",
      targetTimelineId: target.body.id,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("timeline_impact_changed");
    expect(res.body.details).toEqual({ eventCount: 2 });
    const list = await listTimelines(accessToken, bookId);
    expect(list.body.timelines.map((line: { id: string }) => line.id)).toContain(source.body.id);
    const event = await authed("get", `/api/timeline-events/${eventId}`, accessToken);
    expect(event.body.timelineId).toBe(source.body.id);
  });

  it("deletes the line when the expected count still matches", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const source = await createTimeline(accessToken, bookId, { name: "Flashbacks" });
    const target = await createTimeline(accessToken, bookId, { name: "Future" });
    const eventId = await createEventInTimeline(accessToken, bookId, source.body.id, "One");

    const res = await authed("delete", `/api/timelines/${source.body.id}`, accessToken).query({
      expectedEventCount: 1,
      strategy: "move",
      targetTimelineId: target.body.id,
    });

    expect(res.status).toBe(HttpStatus.OK);
    const event = await authed("get", `/api/timeline-events/${eventId}`, accessToken);
    expect(event.body.timelineId).toBe(target.body.id);
  });

  it.each(["-1", "abc"])("rejects expectedEventCount=%s with 400", async (expectedEventCount) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const line = await createTimeline(accessToken, bookId, { name: "Flashbacks" });

    const res = await authed("delete", `/api/timelines/${line.body.id}`, accessToken).query({
      expectedEventCount,
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    const list = await listTimelines(accessToken, bookId);
    expect(list.body.timelines.map((item: { id: string }) => item.id)).toContain(line.body.id);
  });
});
