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
import { ProfileModule } from "../../profile/profile.module.js";
import { QuotesModule } from "../quotes.module.js";

const KYIV_DAYS = [
  {
    day: "2026-03-29",
    instants: {
      firstHour: "2026-03-28T22:30:00.000Z",
      lastHour: "2026-03-29T20:30:00.000Z",
      nextDay: "2026-03-29T21:30:00.000Z",
      previousDay: "2026-03-28T21:30:00.000Z",
    },
    title: "the clocks go forward",
  },
  {
    day: "2026-10-25",
    instants: {
      firstHour: "2026-10-24T21:30:00.000Z",
      lastHour: "2026-10-25T21:30:00.000Z",
      nextDay: "2026-10-25T22:30:00.000Z",
      previousDay: "2026-10-24T20:30:00.000Z",
    },
    title: "the clocks go back",
  },
] as const;

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ProfileModule, QuotesModule]);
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

function readDay(token: string, path: string, day: string): request.Test {
  return request(app.getHttpServer())
    .get(path)
    .query({ createdFrom: day, createdTo: day })
    .set("Authorization", `Bearer ${token}`);
}

async function seedQuotes({
  instants,
  userId,
}: {
  instants: Record<string, string>;
  userId: string;
}): Promise<void> {
  const book = await prisma.book.create({ data: { title: "Dune", userId } });
  await prisma.quote.createMany({
    data: Object.entries(instants).map(([text, createdAt]) => ({
      bookId: book.id,
      createdAt: new Date(createdAt),
      text,
      userId,
    })),
  });
}

function textsOf(res: request.Response): string[] {
  return res.body.items.map((quote: { text: string }) => quote.text);
}

describe("quote date filter in the reader's time zone", () => {
  it.each(KYIV_DAYS)(
    "keeps 00:30 and 23:30 of the Kyiv day when $title",
    async ({ day, instants }) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      await seedQuotes({ instants, userId });

      const list = await readDay(accessToken, "/api/quotes", day);
      const facets = await readDay(accessToken, "/api/quotes/facets", day);

      expect(list.status).toBe(HttpStatus.OK);
      expect(textsOf(list)).toEqual(["lastHour", "firstHour"]);
      expect(list.body.totalCount).toBe(2);
      expect(facets.body.totalCount).toBe(2);
      expect(facets.body.books).toEqual([expect.objectContaining({ count: 2, title: "Dune" })]);
    },
  );

  it("moves the borders with the time zone saved in the settings", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await seedQuotes({
      instants: {
        eveningInNewYork: "2026-05-02T02:00:00.000Z",
        previousEveningInNewYork: "2026-05-01T02:00:00.000Z",
      },
      userId,
    });
    const settings = await request(app.getHttpServer())
      .patch("/api/profile/settings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ timezone: "America/New_York" });
    expect(settings.status).toBe(HttpStatus.OK);

    const list = await readDay(accessToken, "/api/quotes", "2026-05-01");
    const facets = await readDay(accessToken, "/api/quotes/facets", "2026-05-01");

    expect(textsOf(list)).toEqual(["eveningInNewYork"]);
    expect(facets.body.totalCount).toBe(1);
  });
});
