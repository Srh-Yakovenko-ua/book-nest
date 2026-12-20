import type { INestApplication } from "@nestjs/common";

import { addHours, subHours } from "date-fns";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { BooksModule } from "../books.module.js";
import { LIST_RETURN_MARKER } from "../domain/list-return-marker.js";
import { ListReturnMarkerReconciler } from "./list-return-marker.reconciler.js";

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let reconciler: ListReturnMarkerReconciler;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ListsModule]);
  app = context.app;
  prisma = app.get(PrismaService);
  reconciler = app.get(ListReturnMarkerReconciler);
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function seedListWithBooks(count: number): Promise<{ bookIds: string[]; listId: string }> {
  const { userId } = await context.registerVerifyAndLogin();
  const list = await prisma.bookList.create({
    data: { name: "Undo shelf", normalizedName: "undo shelf", userId },
  });
  const bookIds = Array.from({ length: count }, () => randomUUID());
  await prisma.book.createMany({
    data: bookIds.map((id, index) => ({
      firstAuthorName: "",
      id,
      readingStatus: "not_started",
      title: `Removed ${String(index)}`,
      userId,
    })),
  });
  return { bookIds, listId: list.id };
}

async function seedMarkers({
  bookIds,
  expiresAt,
  listId,
}: {
  bookIds: string[];
  expiresAt: Date;
  listId: string;
}): Promise<void> {
  await prisma.listMembershipReturnMarker.createMany({
    data: bookIds.map((bookId, index) => ({
      bookId,
      expiresAt,
      listId,
      position: index + 1,
      tokenHash: `hash-${bookId}`,
    })),
  });
}

describe("ListReturnMarkerReconciler", () => {
  it("deletes expired markers and keeps the live ones", async () => {
    const now = new Date();
    const { bookIds, listId } = await seedListWithBooks(2);
    const [expiredBookId = "", liveBookId = ""] = bookIds;
    await seedMarkers({ bookIds: [expiredBookId], expiresAt: subHours(now, 1), listId });
    await seedMarkers({ bookIds: [liveBookId], expiresAt: addHours(now, 1), listId });

    const deleted = await reconciler.run({ now });

    expect(deleted).toBe(1);
    const surviving = await prisma.listMembershipReturnMarker.findMany({
      select: { bookId: true },
    });
    expect(surviving).toEqual([{ bookId: liveBookId }]);
  });

  it("deletes a marker that expires exactly at the sweep instant", async () => {
    const now = new Date();
    const { bookIds, listId } = await seedListWithBooks(1);
    await seedMarkers({ bookIds, expiresAt: now, listId });

    const deleted = await reconciler.run({ now });

    expect(deleted).toBe(1);
  });

  it("keeps deleting past a single batch so the backlog cannot outrun the sweep", async () => {
    const now = new Date();
    const expiredCount = LIST_RETURN_MARKER.pruneBatchSize + 1;
    const { bookIds, listId } = await seedListWithBooks(expiredCount);
    await seedMarkers({ bookIds, expiresAt: subHours(now, 1), listId });

    const deleted = await reconciler.run({ now });

    expect(deleted).toBe(expiredCount);
    expect(await prisma.listMembershipReturnMarker.count()).toBe(0);
  });

  it("reports nothing to do on an empty table", async () => {
    expect(await reconciler.run({ now: new Date() })).toBe(0);
  });
});
