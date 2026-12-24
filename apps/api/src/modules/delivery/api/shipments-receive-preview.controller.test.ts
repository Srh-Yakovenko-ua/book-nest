import type {
  BookOrderView,
  ReceiveShipmentsPreview,
  ReceiveShipmentsResultView,
  ShipmentContentsReceipt,
} from "@app/shared";
import type { INestApplication } from "@nestjs/common";
import type request from "supertest";

import {
  BookOrderViewSchema,
  ReceiveShipmentsPreviewSchema,
  ReceiveShipmentsResultViewSchema,
  SHIPMENT_BULK_LIMITS,
} from "@app/shared";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { DeliveryModule } from "../delivery.module.js";
import { BookOrderItemsRepository } from "../infrastructure/book-order-items.repository.js";
import { ShipmentsRepository } from "../infrastructure/shipments.repository.js";
import {
  createBooks,
  createOrder,
  getJson,
  itemOf,
  ORDER_ROUTES,
  ownershipOf,
  postJson,
  shipmentOf,
} from "./book-order.fixtures.js";

type ParcelOrder = {
  bookA: string;
  bookB: string;
  looseBook: string;
  order: BookOrderView;
  parcelOne: string;
  parcelTwo: string;
};

const PREVIEW_PATH = "/api/delivery/shipments/receive-preview";
const RECEIVE_PATH = "/api/delivery/shipments/receive";
const STALE_DIGEST = "stale-digest";
const UNKNOWN_SHIPMENT_ID = "00000000-0000-4000-8000-00000000f001";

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

async function confirmedContents(shipmentIds: string[]): Promise<ShipmentContentsReceipt[]> {
  const { items } = await preview(shipmentIds);
  return items.map((item) => {
    if (item.status !== "ready") {
      throw new Error(`parcel ${item.shipmentId} is ${item.status}, not ready`);
    }
    return { contentsDigest: item.contentsDigest, shipmentId: item.shipmentId };
  });
}

function moveBook({
  bookId,
  order,
  shipmentId,
}: {
  bookId: string;
  order: BookOrderView;
  shipmentId: null | string;
}): Promise<request.Response> {
  return post(ORDER_ROUTES.moveItems(order.id), {
    itemIds: [itemOf({ bookId, view: order }).id],
    shipmentId,
  });
}

async function post(path: string, body: object = {}): Promise<request.Response> {
  const response = await postJson({ accessToken: reader.accessToken, app, body, path });
  return response;
}

async function postOk(path: string): Promise<void> {
  const response = await post(path);
  if (response.status !== 200) {
    throw new Error(`${path} failed with ${response.status}: ${JSON.stringify(response.body)}`);
  }
}

async function preview(shipmentIds: string[]): Promise<ReceiveShipmentsPreview> {
  const response = await post(PREVIEW_PATH, { shipmentIds });
  return ReceiveShipmentsPreviewSchema.parse(response.body);
}

async function readOrder(orderId: string): Promise<BookOrderView> {
  const response = await getJson({
    accessToken: reader.accessToken,
    app,
    path: ORDER_ROUTES.order(orderId),
  });
  return BookOrderViewSchema.parse(response.body);
}

async function receive(body: object): Promise<ReceiveShipmentsResultView> {
  const response = await post(RECEIVE_PATH, body);
  return ReceiveShipmentsResultViewSchema.parse(response.body);
}

async function seedParcels(): Promise<ParcelOrder> {
  const { accessToken } = reader;
  const [bookA = "", bookB = "", bookC = "", bookD = "", looseBook = ""] = await createBooks({
    accessToken,
    app,
    titles: ["A", "B", "C", "D", "Loose"],
  });
  const order = await createOrder({
    accessToken,
    app,
    input: {
      currency: "UAH",
      items: [bookA, bookB, bookC, bookD, looseBook].map((bookId) => ({ bookId, price: 100 })),
      shipments: [{ bookIds: [bookA, bookB], trackingNumber: "NP-1" }, { bookIds: [bookC, bookD] }],
      storeName: "Yakaboo",
    },
  });
  return {
    bookA,
    bookB,
    looseBook,
    order,
    parcelOne: shipmentOf({ bookId: bookA, view: order }).id,
    parcelTwo: shipmentOf({ bookId: bookC, view: order }).id,
  };
}

describe("POST /api/delivery/shipments/receive-preview", () => {
  it("counts the whole contents of every ready parcel and labels it", async () => {
    const { parcelOne, parcelTwo } = await seedParcels();

    await expect(preview([parcelOne, parcelTwo])).resolves.toMatchObject({
      activeBookCount: 4,
      eligibleShipmentCount: 2,
      items: [
        { activeBookCount: 2, label: "NP-1", shipmentId: parcelOne, status: "ready" },
        { activeBookCount: 2, label: "Yakaboo", shipmentId: parcelTwo, status: "ready" },
      ],
    });
  });

  it("does not count a cancelled book", async () => {
    const { bookA, order, parcelOne } = await seedParcels();
    await postOk(ORDER_ROUTES.cancelItem(itemOf({ bookId: bookA, view: order }).id));

    await expect(preview([parcelOne])).resolves.toMatchObject({
      activeBookCount: 1,
      items: [{ activeBookCount: 1, status: "ready" }],
    });
  });

  it("names a received, a cancelled and a missing parcel for what they are", async () => {
    const { parcelOne, parcelTwo } = await seedParcels();
    await postOk(ORDER_ROUTES.receiveShipment(parcelOne));
    await postOk(ORDER_ROUTES.cancelShipment(parcelTwo));

    await expect(preview([parcelOne, parcelTwo, UNKNOWN_SHIPMENT_ID])).resolves.toEqual({
      activeBookCount: 0,
      eligibleShipmentCount: 0,
      items: [
        { label: "NP-1", shipmentId: parcelOne, status: "already_received" },
        { label: "Yakaboo", shipmentId: parcelTwo, status: "not_active" },
        { shipmentId: UNKNOWN_SHIPMENT_ID, status: "unavailable" },
      ],
    });
  });

  it("tells a stranger no more about a foreign parcel than about a missing one", async () => {
    const { parcelOne } = await seedParcels();
    reader = await context.registerVerifyAndLogin();

    const response = await post(PREVIEW_PATH, { shipmentIds: [parcelOne] });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      activeBookCount: 0,
      eligibleShipmentCount: 0,
      items: [{ shipmentId: parcelOne, status: "unavailable" }],
    });
  });

  it("writes nothing", async () => {
    const { bookA, order, parcelOne, parcelTwo } = await seedParcels();
    const before = await readOrder(order.id);

    await preview([parcelOne, parcelTwo]);

    await expect(readOrder(order.id)).resolves.toEqual(before);
    await expect(
      ownershipOf({ accessToken: reader.accessToken, app, bookId: bookA }),
    ).resolves.toBe("in_transit");
  });

  it.each([
    { name: "an empty list", shipmentIds: [] },
    { name: "a repeated parcel", shipmentIds: [UNKNOWN_SHIPMENT_ID, UNKNOWN_SHIPMENT_ID] },
    {
      name: "more parcels than one batch holds",
      shipmentIds: Array.from({ length: SHIPMENT_BULK_LIMITS.shipmentIdsMax + 1 }, () =>
        randomUUID(),
      ),
    },
  ])("rejects $name", async ({ shipmentIds }) => {
    const response = await post(PREVIEW_PATH, { shipmentIds });

    expect(response.status).toBe(400);
  });

  it("requires a signed-in reader", async () => {
    const response = await postJson({
      accessToken: "not-a-token",
      app,
      body: { shipmentIds: [UNKNOWN_SHIPMENT_ID] },
      path: PREVIEW_PATH,
    });

    expect(response.status).toBe(401);
  });
});

describe("POST /api/delivery/shipments/receive with confirmed contents", () => {
  it("receives parcels whose contents did not change", async () => {
    const { parcelOne, parcelTwo } = await seedParcels();
    const shipmentIds = [parcelTwo, parcelOne];

    await expect(
      receive({ expectedContents: await confirmedContents(shipmentIds), shipmentIds }),
    ).resolves.toEqual({ receivedBookCount: 4, receivedShipmentIds: shipmentIds, skipped: [] });
  });

  it("reports a parcel received since the preview as already received", async () => {
    const { parcelOne } = await seedParcels();
    const expectedContents = await confirmedContents([parcelOne]);
    await postOk(ORDER_ROUTES.receiveShipment(parcelOne));

    await expect(receive({ expectedContents, shipmentIds: [parcelOne] })).resolves.toEqual({
      receivedBookCount: 0,
      receivedShipmentIds: [],
      skipped: [{ reason: "already_received", shipmentId: parcelOne }],
    });
  });

  it.each([
    {
      change: "a book was added",
      run: ({ looseBook, order, parcelOne }: ParcelOrder) =>
        moveBook({ bookId: looseBook, order, shipmentId: parcelOne }),
    },
    {
      change: "a book was moved out",
      run: ({ bookA, order }: ParcelOrder) => moveBook({ bookId: bookA, order, shipmentId: null }),
    },
    {
      change: "a book was cancelled",
      run: ({ bookA, order }: ParcelOrder) =>
        post(ORDER_ROUTES.cancelItem(itemOf({ bookId: bookA, view: order }).id)),
    },
  ])("skips only the parcel where $change", async ({ run }) => {
    const parcels = await seedParcels();
    const { bookB, order, parcelOne, parcelTwo } = parcels;
    const shipmentIds = [parcelOne, parcelTwo];
    const expectedContents = await confirmedContents(shipmentIds);
    expect((await run(parcels)).status).toBe(200);

    await expect(receive({ expectedContents, shipmentIds })).resolves.toEqual({
      receivedBookCount: 2,
      receivedShipmentIds: [parcelTwo],
      skipped: [{ reason: "contents_changed", shipmentId: parcelOne }],
    });

    const view = await readOrder(order.id);
    expect(view.shipments.find((shipment) => shipment.id === parcelOne)).toMatchObject({
      receivedAt: null,
      status: "ordered",
    });
    expect(
      view.items
        .filter((item) => item.shipmentId === parcelOne)
        .every((item) => item.receivedAt === null),
    ).toBe(true);
    await expect(
      ownershipOf({ accessToken: reader.accessToken, app, bookId: bookB }),
    ).resolves.toBe("in_transit");
  });

  it.each([
    { covered: [], name: "misses a parcel" },
    { covered: ["parcel", "unknown"], name: "names a parcel nobody asked for" },
    { covered: ["parcel", "parcel"], name: "names a parcel twice" },
  ])("rejects confirmed contents that $name", async ({ covered }) => {
    const { parcelOne } = await seedParcels();

    const response = await post(RECEIVE_PATH, {
      expectedContents: covered.map((parcel) => ({
        contentsDigest: STALE_DIGEST,
        shipmentId: parcel === "parcel" ? parcelOne : UNKNOWN_SHIPMENT_ID,
      })),
      shipmentIds: [parcelOne],
    });

    expect(response.status).toBe(400);
  });

  it("waits for a move out of the parcel that is still running and then sees it", async () => {
    const { bookA, order, parcelOne, parcelTwo } = await seedParcels();
    const expectedContents = await confirmedContents([parcelOne]);
    const itemIds = [itemOf({ bookId: bookA, view: order }).id];
    const { userId } = reader;

    const pending = await prisma.$transaction(async (tx) => {
      await app
        .get(ShipmentsRepository)
        .lockActive({ orderId: order.id, shipmentId: parcelTwo, userId }, tx);
      await app
        .get(BookOrderItemsRepository)
        .moveToShipment({ itemIds, orderId: order.id, shipmentId: parcelTwo, userId }, tx);
      const response = receive({ expectedContents, shipmentIds: [parcelOne] });
      await waitForLockWaiter(prisma);
      return { response };
    }, LOCK_HOLDER_TRANSACTION);

    await expect(pending.response).resolves.toEqual({
      receivedBookCount: 0,
      receivedShipmentIds: [],
      skipped: [{ reason: "contents_changed", shipmentId: parcelOne }],
    });
  });

  it("lets either the batch or a move between its parcels win, never half of both", async () => {
    const { bookA, order, parcelOne, parcelTwo } = await seedParcels();
    const shipmentIds = [parcelOne, parcelTwo];
    const expectedContents = await confirmedContents(shipmentIds);

    const [result, move] = await Promise.all([
      receive({ expectedContents, shipmentIds }),
      moveBook({ bookId: bookA, order, shipmentId: parcelTwo }),
    ]);

    const moveWon = move.status === 200;
    expect([200, 400, 409]).toContain(move.status);
    expect(result).toEqual(
      moveWon
        ? {
            receivedBookCount: 0,
            receivedShipmentIds: [],
            skipped: shipmentIds.map((shipmentId) => ({ reason: "contents_changed", shipmentId })),
          }
        : { receivedBookCount: 4, receivedShipmentIds: shipmentIds, skipped: [] },
    );
  });
});
