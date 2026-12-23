import type { CreateBookOrderInput } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookOrderItemsRepository } from "../infrastructure/book-order-items.repository.js";
import type { BookOrdersRepository } from "../infrastructure/book-orders.repository.js";
import type { OrderBooksRepository } from "../infrastructure/order-books.repository.js";
import type { BookOrderViewLoader } from "./book-order-view.loader.js";
import type { ShipmentDeliveryServiceResolver } from "./shipment-delivery-service.resolver.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { Prisma as PrismaNamespace } from "../../../generated/prisma/client.js";
import { BookOrderService } from "./book-order.service.js";

const USER = "user-1";
const BOOK_A = "book-a";
const BOOK_B = "book-b";
const ORDER_ID = "order-1";

const TX = { marker: "tx" } as unknown as Prisma.TransactionClient;

const emptyOrderRow = {
  createdAt: new Date("2026-08-01T00:00:00.000Z"),
  currency: "UAH",
  deliveryPrice: null,
  discount: null,
  id: ORDER_ID,
  isFree: false,
  items: [],
  note: null,
  orderDate: null,
  orderNumber: null,
  shipments: [],
  storeName: "Bookstore",
  totalAmount: new PrismaNamespace.Decimal(500),
  updatedAt: new Date("2026-08-01T00:00:00.000Z"),
  userId: USER,
};

function activeOrderItemConflict(): PrismaNamespace.PrismaClientKnownRequestError {
  return new PrismaNamespace.PrismaClientKnownRequestError("duplicate", {
    clientVersion: "7.8.0",
    code: "P2002",
    meta: { target: "book_order_items_active_book_idx" },
  });
}

function buildService(overrides: {
  books?: Partial<OrderBooksRepository>;
  items?: Partial<BookOrderItemsRepository>;
  orders?: Partial<BookOrdersRepository>;
  resolver?: Partial<ShipmentDeliveryServiceResolver>;
}) {
  const orders = {
    acquireOrderLock: vi.fn().mockResolvedValue(undefined),
    create: vi.fn().mockResolvedValue(emptyOrderRow),
    findOwnedById: vi.fn().mockResolvedValue(emptyOrderRow),
    updateOwned: vi.fn().mockResolvedValue(1),
    ...overrides.orders,
  } as unknown as BookOrdersRepository;
  const items = {
    clearPricesForOrder: vi.fn().mockResolvedValue(0),
    findActiveBookIds: vi.fn().mockResolvedValue([]),
    ...overrides.items,
  } as unknown as BookOrderItemsRepository;
  const books = {
    applyOwnership: vi.fn(({ bookIds }: { bookIds: string[] }) =>
      Promise.resolve(new Set(bookIds).size),
    ),
    listOwned: vi.fn().mockResolvedValue([
      { id: BOOK_A, ownershipStatus: "want_to_buy" },
      { id: BOOK_B, ownershipStatus: "none" },
    ]),
    lockActive: vi.fn(({ bookIds }: { bookIds: string[] }) =>
      Promise.resolve([...new Set(bookIds)]),
    ),
    ...overrides.books,
  } as unknown as OrderBooksRepository;
  const resolver = {
    resolve: vi
      .fn()
      .mockResolvedValue({ deliveryServiceId: "service-1", deliveryServiceName: "Nova Poshta" }),
    ...overrides.resolver,
  } as unknown as ShipmentDeliveryServiceResolver;
  const viewLoader = {
    loadOrThrow: vi.fn().mockResolvedValue({ id: ORDER_ID }),
  } as unknown as BookOrderViewLoader;
  const transactionRunner = {
    run: vi.fn((work: (tx: Prisma.TransactionClient) => Promise<unknown>) => work(TX)),
  } as unknown as TransactionRunner;

  return {
    books,
    items,
    orders,
    resolver,
    service: new BookOrderService(orders, items, books, resolver, viewLoader, transactionRunner),
    transactionRunner,
    viewLoader,
  };
}

function createInput(overrides: Partial<CreateBookOrderInput> = {}): CreateBookOrderInput {
  return {
    currency: "UAH",
    isFree: false,
    items: [
      { bookId: BOOK_A, price: 100 },
      { bookId: BOOK_B, price: 150 },
    ],
    storeName: "Bookstore",
    ...overrides,
  };
}

describe("BookOrderService.create", () => {
  it("normalizes a complete financial breakdown before persistence", async () => {
    const { orders, service } = buildService({});

    await service.create({
      input: createInput({
        deliveryPrice: 100,
        discount: 200,
        items: [
          { bookId: BOOK_A, price: 500 },
          { bookId: BOOK_B, price: 600 },
        ],
      }),
      userId: USER,
    });

    expect(orders.create).toHaveBeenCalledWith(
      expect.objectContaining({
        order: expect.objectContaining({ totalAmount: 1000 }),
      }),
      TX,
    );
  });

  it("rejects a conflicting client total before persistence", async () => {
    const { orders, service } = buildService({});

    await expect(
      service.create({
        input: createInput({
          deliveryPrice: 100,
          discount: 200,
          items: [
            { bookId: BOOK_A, price: 500 },
            { bookId: BOOK_B, price: 600 },
          ],
          totalAmount: 200,
        }),
        userId: USER,
      }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(orders.create).not.toHaveBeenCalled();
  });

  it("refuses an order that names a book the reader does not own", async () => {
    const { orders, service } = buildService({
      books: { listOwned: vi.fn().mockResolvedValue([{ id: BOOK_A, ownershipStatus: "none" }]) },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(orders.create).not.toHaveBeenCalled();
  });

  it("refuses a book that already travels inside another live order", async () => {
    const { orders, service } = buildService({
      items: { findActiveBookIds: vi.fn().mockResolvedValue([BOOK_B]) },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toThrow(
      "This book already has an active delivery",
    );
    expect(orders.create).not.toHaveBeenCalled();
  });

  it("refuses a book the reader already owns", async () => {
    const { service } = buildService({
      books: {
        listOwned: vi.fn().mockResolvedValue([
          { id: BOOK_A, ownershipStatus: "want_to_buy" },
          { id: BOOK_B, ownershipStatus: "owned" },
        ]),
      },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("puts every ordered book in transit inside the same transaction", async () => {
    const { books, orders, service, transactionRunner } = buildService({});

    await service.create({ input: createInput(), userId: USER });

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(orders.create).toHaveBeenCalledWith(expect.anything(), TX);
    expect(books.applyOwnership).toHaveBeenCalledWith(
      expect.objectContaining({
        bookIds: [BOOK_A, BOOK_B],
        ownershipStatus: "in_transit",
        userId: USER,
      }),
      TX,
    );
  });

  it("locks the active book rows before it checks whether they can be ordered", async () => {
    const { books, service } = buildService({});

    await service.create({ input: createInput(), userId: USER });

    expect(books.lockActive).toHaveBeenCalledWith({ bookIds: [BOOK_A, BOOK_B], userId: USER }, TX);
    const [lockOrder] = vi.mocked(books.lockActive).mock.invocationCallOrder;
    const [listOrder] = vi.mocked(books.listOwned).mock.invocationCallOrder;
    expect(lockOrder).toBeLessThan(listOrder ?? 0);
  });

  it("refuses the order when a book left the library before it went in transit", async () => {
    const { service } = buildService({
      books: { applyOwnership: vi.fn().mockResolvedValue(1) },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("carries one order, two parcels and five books through the same use case", async () => {
    const bookIds = ["b1", "b2", "b3", "b4", "b5"];
    const { orders, resolver, service } = buildService({
      books: {
        listOwned: vi
          .fn()
          .mockResolvedValue(bookIds.map((id) => ({ id, ownershipStatus: "want_to_buy" }))),
      },
    });

    await service.create({
      input: createInput({
        items: bookIds.map((bookId) => ({ bookId })),
        shipments: [
          { bookIds: bookIds.slice(0, 3), deliveryService: "Nova Poshta" },
          { bookIds: bookIds.slice(3), status: "in_transit" },
        ],
        totalAmount: 500,
      }),
      userId: USER,
    });

    expect(resolver.resolve).toHaveBeenCalledTimes(2);
    const createArgs = vi.mocked(orders.create).mock.calls[0]?.[0];
    expect(createArgs?.shipments.map((shipment) => shipment.bookIds)).toEqual([
      bookIds.slice(0, 3),
      bookIds.slice(3),
    ]);
    expect(createArgs?.shipments.map((shipment) => shipment.data.status)).toEqual([
      "ordered",
      "in_transit",
    ]);
    expect(createArgs?.shipments[0]?.data.deliveryServiceName).toBe("Nova Poshta");
  });

  it("looks a delivery service up once however many parcels name it", async () => {
    const parcels = [
      { bookId: "b1", deliveryService: "Nova Poshta" },
      { bookId: "b2", deliveryService: "Nova Poshta" },
      { bookId: "b3", deliveryService: "Nova Poshta" },
      { bookId: "b4", deliveryService: "Ukrposhta" },
      { bookId: "b5", deliveryService: "Ukrposhta" },
      { bookId: "b6", deliveryService: undefined },
    ];
    const { orders, resolver, service } = buildService({
      books: {
        listOwned: vi
          .fn()
          .mockResolvedValue(
            parcels.map((parcel) => ({ id: parcel.bookId, ownershipStatus: "want_to_buy" })),
          ),
      },
    });

    await service.create({
      input: createInput({
        items: parcels.map((parcel) => ({ bookId: parcel.bookId })),
        shipments: parcels.map((parcel) => ({
          bookIds: [parcel.bookId],
          deliveryService: parcel.deliveryService,
        })),
        totalAmount: 500,
      }),
      userId: USER,
    });

    expect(resolver.resolve).toHaveBeenCalledTimes(3);
    const createArgs = vi.mocked(orders.create).mock.calls[0]?.[0];
    expect(createArgs?.shipments.map((shipment) => shipment.bookIds)).toEqual(
      parcels.map((parcel) => [parcel.bookId]),
    );
  });

  it("turns the active-item index violation into a friendly conflict", async () => {
    const { service } = buildService({
      orders: { create: vi.fn().mockRejectedValue(activeOrderItemConflict()) },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toThrow(
      "This book already has an active delivery",
    );
  });

  it("lets an unrelated database failure through untouched", async () => {
    const { service } = buildService({
      orders: { create: vi.fn().mockRejectedValue(new Error("connection lost")) },
    });

    await expect(service.create({ input: createInput(), userId: USER })).rejects.toThrow(
      "connection lost",
    );
  });
});

describe("BookOrderService.update", () => {
  it("recalculates total when delivery or discount changes", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          items: [{ price: new PrismaNamespace.Decimal(500) }],
        }),
      },
    });

    await service.update({
      input: { deliveryPrice: 100, discount: 50 },
      orderId: ORDER_ID,
      userId: USER,
    });

    expect(orders.updateOwned).toHaveBeenCalledWith(
      {
        data: { deliveryPrice: 100, discount: 50, totalAmount: 550 },
        orderId: ORDER_ID,
        userId: USER,
      },
      TX,
    );
  });

  it("stores a free order at a canonical total of zero and drops its amounts", async () => {
    const { items, orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          deliveryPrice: new PrismaNamespace.Decimal(100),
          items: [{ price: new PrismaNamespace.Decimal(500) }],
        }),
      },
    });

    await service.update({ input: { isFree: true }, orderId: ORDER_ID, userId: USER });

    expect(items.clearPricesForOrder).toHaveBeenCalledWith({ orderId: ORDER_ID, userId: USER }, TX);
    expect(orders.updateOwned).toHaveBeenCalledWith(
      {
        data: { deliveryPrice: null, discount: null, isFree: true, totalAmount: 0 },
        orderId: ORDER_ID,
        userId: USER,
      },
      TX,
    );
  });

  it("refuses to leave an order without a total anybody can read", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          currency: "UAH",
          items: [{ price: new PrismaNamespace.Decimal(500) }, { price: null }],
        }),
      },
    });

    await expect(
      service.update({ input: { totalAmount: null }, orderId: ORDER_ID, userId: USER }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(orders.updateOwned).not.toHaveBeenCalled();
  });

  it("changes only the note of an order whose stored amounts would not pass today", async () => {
    const { items, orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({ ...emptyOrderRow, currency: null }),
      },
    });

    await service.update({ input: { note: "Call first" }, orderId: ORDER_ID, userId: USER });

    expect(orders.updateOwned).toHaveBeenCalledWith(
      { data: { note: "Call first" }, orderId: ORDER_ID, userId: USER },
      TX,
    );
    expect(items.clearPricesForOrder).not.toHaveBeenCalled();
  });

  it("rejects a discount that would make the recalculated total negative", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          items: [{ price: new PrismaNamespace.Decimal(500) }],
        }),
      },
    });

    await expect(
      service.update({ input: { discount: 501 }, orderId: ORDER_ID, userId: USER }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(orders.updateOwned).not.toHaveBeenCalled();
  });

  it("refuses an order date later than a parcel that is already expected", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          shipments: [{ expectedDeliveryDate: new Date("2026-08-05T00:00:00.000Z") }],
        }),
      },
    });

    await expect(
      service.update({ input: { orderDate: "2026-08-10" }, orderId: ORDER_ID, userId: USER }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(orders.updateOwned).not.toHaveBeenCalled();
  });

  it("accepts an order date that still precedes every expected delivery", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          shipments: [{ expectedDeliveryDate: new Date("2026-08-05T00:00:00.000Z") }],
        }),
        updateOwned: vi.fn().mockResolvedValue(1),
      },
    });

    await service.update({
      input: { orderDate: "2026-08-05", storeName: "Other store" },
      orderId: ORDER_ID,
      userId: USER,
    });

    expect(orders.updateOwned).toHaveBeenCalledWith(
      {
        data: {
          orderDate: new Date("2026-08-05T00:00:00.000Z"),
          storeName: "Other store",
        },
        orderId: ORDER_ID,
        userId: USER,
      },
      TX,
    );
  });

  it("does not hold parcels to the stored order date once that date is cleared", async () => {
    const { orders, service } = buildService({
      orders: {
        findOwnedById: vi.fn().mockResolvedValue({
          ...emptyOrderRow,
          orderDate: new Date("2026-08-10T00:00:00.000Z"),
          shipments: [{ expectedDeliveryDate: new Date("2026-08-05T00:00:00.000Z") }],
        }),
      },
    });

    await service.update({ input: { orderDate: null }, orderId: ORDER_ID, userId: USER });

    expect(orders.updateOwned).toHaveBeenCalledWith(
      { data: { orderDate: null }, orderId: ORDER_ID, userId: USER },
      TX,
    );
  });

  it("reports a missing order rather than patching nothing", async () => {
    const { service } = buildService({
      orders: { findOwnedById: vi.fn().mockResolvedValue(null) },
    });

    await expect(
      service.update({ input: { note: "hi" }, orderId: ORDER_ID, userId: USER }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
