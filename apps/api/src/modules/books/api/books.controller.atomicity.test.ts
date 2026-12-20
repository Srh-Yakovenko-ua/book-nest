import type { INestApplication } from "@nestjs/common";

import { BOOK_SERIES_PART_NUMBER_TAKEN_CODE } from "@app/shared";
import request, { type Response } from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { defaultUserToday } from "../../../test/user-today.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ORDER_ROUTES, postJson } from "../../delivery/api/book-order.fixtures.js";
import { ListsModule } from "../../lists/lists.module.js";
import { BooksModule } from "../books.module.js";

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ListsModule]);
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

function createBook(accessToken: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post("/api/books")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function listLists(accessToken: string): request.Test {
  return request(app.getHttpServer())
    .get("/api/lists")
    .set("Authorization", `Bearer ${accessToken}`);
}

function listSeries(accessToken: string): request.Test {
  return request(app.getHttpServer())
    .get("/api/series")
    .set("Authorization", `Bearer ${accessToken}`);
}

describe("books create atomicity", () => {
  it("rolls back a newly created list when the part-number check fails after the sub-writes", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const seed = await createBook(accessToken, {
      authors: [{ name: "Sarah J. Maas" }],
      bookType: "series_part",
      newSeries: { name: "Throne of Glass", status: "ongoing" },
      partNumber: 1,
      title: "Throne of Glass",
    });
    expect(seed.status).toBe(201);
    const seriesId = seed.body.series.id;

    const listsBefore = await listLists(accessToken);
    const seriesBefore = await listSeries(accessToken);
    expect(listsBefore.body.totalCount).toBe(0);
    expect(seriesBefore.body.totalCount).toBe(1);

    const failed = await createBook(accessToken, {
      authors: [{ name: "Sarah J. Maas" }],
      bookType: "series_part",
      newLists: [{ name: "Orphaned On Rollback" }],
      partNumber: 1,
      seriesId,
      title: "Crown of Midnight",
    });
    expect(failed.status).toBe(400);
    expect(failed.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: BOOK_SERIES_PART_NUMBER_TAKEN_CODE, field: "partNumber" }),
      ]),
    );

    const listsAfter = await listLists(accessToken);
    const seriesAfter = await listSeries(accessToken);
    expect(listsAfter.body.totalCount).toBe(listsBefore.body.totalCount);
    expect(seriesAfter.body.totalCount).toBe(seriesBefore.body.totalCount);
  });
});

const RACE = {
  iterations: 3,
  loanDate: defaultUserToday(),
  orders: ["obligation first", "delete first"],
} as const;

type RaceOrder = (typeof RACE.orders)[number];

const LOAN_RACE_ENDINGS = [
  {
    bookTrashed: false,
    deleteCode: "book_delete_blocked",
    deleteReasons: ["active_loan"],
    deleteStatus: 409,
    loanRows: ["active"],
    loanStatus: 200,
  },
  {
    bookTrashed: true,
    deleteCode: null,
    deleteReasons: null,
    deleteStatus: 200,
    loanRows: [],
    loanStatus: 404,
  },
];

const ORDER_RACE_ENDINGS = [
  {
    bookTrashed: false,
    deleteAffected: 0,
    deleteItem: { reasons: ["active_delivery"], status: "blocked" },
    orderItems: 1,
    orderStatus: 201,
  },
  {
    bookTrashed: true,
    deleteAffected: 1,
    deleteItem: { reasons: null, status: "deleted" },
    orderItems: 0,
    orderStatus: 404,
  },
];

function authed(method: "delete" | "post", path: string, accessToken: string): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${accessToken}`);
}

async function createRaceBook(
  accessToken: string,
  input: { ownershipStatus: "none" | "owned"; title: string },
): Promise<string> {
  const res = await createBook(accessToken, { authors: [{ name: "Frank Herbert" }], ...input });
  expect(res.status).toBe(201);
  return res.body.id;
}

function dispatch(send: () => request.Test): Promise<Response> {
  return send().then((res) => res);
}

async function isTrashed(bookId: string): Promise<boolean> {
  const row = await app.get(PrismaService).book.findUniqueOrThrow({
    select: { deletedAt: true },
    where: { id: bookId },
  });
  return row.deletedAt !== null;
}

async function loanRaceOutcome({
  bookId,
  loan,
  removal,
}: {
  bookId: string;
  loan: Response;
  removal: Response;
}): Promise<Record<string, unknown>> {
  const loans = await app.get(PrismaService).bookLoan.findMany({
    select: { status: true },
    where: { bookId },
  });
  return {
    bookTrashed: await isTrashed(bookId),
    deleteCode: removal.body.code ?? null,
    deleteReasons: removal.body.details?.reasons ?? null,
    deleteStatus: removal.status,
    loanRows: loans.map((row) => row.status),
    loanStatus: loan.status,
  };
}

async function orderRaceOutcome({
  bookId,
  order,
  removal,
}: {
  bookId: string;
  order: Response;
  removal: Response;
}): Promise<Record<string, unknown>> {
  const orderItems = await app.get(PrismaService).bookOrderItem.count({ where: { bookId } });
  const [item] = removal.body.items ?? [];
  return {
    bookTrashed: await isTrashed(bookId),
    deleteAffected: removal.body.affected,
    deleteItem: { reasons: item?.reasons ?? null, status: item?.status ?? null },
    orderItems,
    orderStatus: order.status,
  };
}

async function race({
  obligation,
  order,
  removal,
}: {
  obligation: () => request.Test;
  order: RaceOrder;
  removal: () => request.Test;
}): Promise<{ obligation: Response; removal: Response }> {
  const obligationFirst = order === "obligation first";
  const first = dispatch(obligationFirst ? obligation : removal);
  const second = dispatch(obligationFirst ? removal : obligation);
  const [firstRes, secondRes] = await Promise.all([first, second]);
  return obligationFirst
    ? { obligation: firstRes, removal: secondRes }
    : { obligation: secondRes, removal: firstRes };
}

describe("deleting a book while an obligation starts on it", () => {
  it.each(RACE.orders)(
    "ends with either an active loan on a kept book or a trashed book without a loan (%s)",
    async (order) => {
      const { accessToken } = await context.registerVerifyAndLogin();

      for (let attempt = 0; attempt < RACE.iterations; attempt += 1) {
        const bookId = await createRaceBook(accessToken, {
          ownershipStatus: "owned",
          title: `Loan race ${attempt}`,
        });

        const { obligation, removal } = await race({
          obligation: () =>
            authed("post", `/api/books/${bookId}/loan`, accessToken).send({
              direction: "lent",
              loanDate: RACE.loanDate,
              personName: "Olha",
            }),
          order,
          removal: () => authed("delete", `/api/books/${bookId}`, accessToken),
        });

        expect(LOAN_RACE_ENDINGS).toContainEqual(
          await loanRaceOutcome({ bookId, loan: obligation, removal }),
        );
      }
    },
  );

  it.each(RACE.orders)(
    "ends with either an active delivery on a kept book or a trashed book without an order (%s)",
    async (order) => {
      const { accessToken } = await context.registerVerifyAndLogin();

      for (let attempt = 0; attempt < RACE.iterations; attempt += 1) {
        const bookId = await createRaceBook(accessToken, {
          ownershipStatus: "none",
          title: `Order race ${attempt}`,
        });

        const { obligation, removal } = await race({
          obligation: () =>
            postJson({
              accessToken,
              app,
              body: { currency: "UAH", isFree: true, items: [{ bookId }], storeName: "Yakaboo" },
              path: ORDER_ROUTES.orders,
            }),
          order,
          removal: () =>
            authed("post", "/api/books/bulk/delete", accessToken).send({ bookIds: [bookId] }),
        });

        expect(ORDER_RACE_ENDINGS).toContainEqual(
          await orderRaceOutcome({ bookId, order: obligation, removal }),
        );
      }
    },
  );
});
