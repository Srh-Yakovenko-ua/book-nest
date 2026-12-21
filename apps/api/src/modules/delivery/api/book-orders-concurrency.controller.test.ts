import type { BookOrderView } from "@app/shared";
import type { INestApplication } from "@nestjs/common";
import type request from "supertest";

import { BookOrderViewSchema } from "@app/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { DeliveryModule } from "../delivery.module.js";
import { BookOrdersRepository } from "../infrastructure/book-orders.repository.js";
import {
  createBook,
  createOrder,
  getJson,
  ORDER_ROUTES,
  patchJson,
} from "./book-order.fixtures.js";

const DELIVERY = { deliveryPrice: 50 };
const DISCOUNT = { discount: 10 };
const SETTLED_ORDER = { ...DELIVERY, ...DISCOUNT, totalAmount: 140 };

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let reader: AuthenticatedUser;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, DeliveryModule]);
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  context.reset();
  reader = await context.registerVerifyAndLogin();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function createHundredOrder(): Promise<BookOrderView> {
  const { accessToken } = reader;
  const bookId = await createBook({ accessToken, app, title: "Dune" });
  return createOrder({
    accessToken,
    app,
    input: { currency: "UAH", items: [{ bookId, price: 100 }], storeName: "Yakaboo" },
  });
}

async function patchOrder(orderId: string, body: object): Promise<request.Response> {
  const response = await patchJson({
    accessToken: reader.accessToken,
    app,
    body,
    path: ORDER_ROUTES.order(orderId),
  });
  return response;
}

async function readOrder(orderId: string): Promise<BookOrderView> {
  const response = await getJson({
    accessToken: reader.accessToken,
    app,
    path: ORDER_ROUTES.order(orderId),
  });
  return BookOrderViewSchema.parse(response.body);
}

describe("two edits of one order's money at the same time", () => {
  it.each([
    { committed: { ...DELIVERY, totalAmount: 150 }, name: "discount", waiting: DISCOUNT },
    { committed: { ...DISCOUNT, totalAmount: 90 }, name: "delivery price", waiting: DELIVERY },
  ])(
    "prices a $name edit from the edit that committed while it waited",
    async ({ committed, waiting }) => {
      const order = await createHundredOrder();

      const pending = await prisma.$transaction(async (tx) => {
        await app
          .get(BookOrdersRepository)
          .acquireOrderLock({ orderId: order.id, userId: reader.userId }, tx);
        const response = patchOrder(order.id, waiting);
        await waitForLockWaiter(prisma);
        await tx.bookOrder.update({ data: committed, where: { id: order.id } });
        return { response };
      }, LOCK_HOLDER_TRANSACTION);

      expect((await pending.response).status).toBe(200);
      expect(await readOrder(order.id)).toMatchObject(SETTLED_ORDER);
    },
  );

  it("ends at 140 when both edits are sent together, whichever is first", async () => {
    for (const edits of [
      [DELIVERY, DISCOUNT],
      [DISCOUNT, DELIVERY],
    ]) {
      const order = await createHundredOrder();

      const responses = await Promise.all(edits.map((edit) => patchOrder(order.id, edit)));

      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect(await readOrder(order.id)).toMatchObject(SETTLED_ORDER);
    }
  });
});
