import type { BookOrderView, CreateBookOrderInput } from "@app/shared";

import { CreateBookOrderInputSchema } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { FieldIssueMessages } from "@/lib/localized-issue";

import { makeBookView } from "@/features/books/components/book-details.fixtures";

import {
  type CreateBookOrderDraft,
  createEmptyShipment,
  EMPTY_CREATE_BOOK_ORDER_DRAFT,
  EMPTY_ORDER,
  toCreateBookOrderInput,
} from "./create-book-order-draft";
import {
  clientDraftErrors,
  serverDraftErrors,
  standingServerErrors,
  wasOrderCreatedFrom,
} from "./create-order-issues";

const BOOK_1 = "11111111-1111-4111-8111-111111111111";
const BOOK_2 = "22222222-2222-4222-8222-222222222222";
const SHIPMENT_1 = "44444444-4444-4444-8444-444444444444";
const SHIPMENT_2 = "55555555-5555-4555-8555-555555555555";

const messages: FieldIssueMessages = {
  dateInvalid: "date",
  html: "html",
  invalid: "invalid",
  required: "required",
  tooLarge: (max) => `max ${max}`,
  tooLong: (max) => `long ${max}`,
  tooMany: (max) => `many ${max}`,
  tooShort: (min) => `short ${min}`,
  tooSmall: (min) => `min ${min}`,
  wholeNumber: "whole",
};

const texts = {
  booksRequired: "books required",
  currencyRequired: "currency required",
  expectedBeforeOrder: "expected before order",
  itemPricesRequired: "item prices required",
  messages,
  negativeTotal: "negative total",
  orderDateInFuture: "future date",
  positiveTotal: "positive total",
  shipmentBooksRequired: "shipment books required",
  storeRequired: "store required",
  totalRequired: "total required",
  trackingUrl: "tracking url",
};

const pricedDraft: CreateBookOrderDraft = {
  ...EMPTY_CREATE_BOOK_ORDER_DRAFT,
  books: [
    { book: makeBookView({ id: BOOK_1 }), price: "100" },
    { book: makeBookView({ id: BOOK_2 }), price: "200" },
  ],
  financialMode: "items",
  order: { ...EMPTY_ORDER, orderDate: "2026-03-10", storeName: "Yakaboo" },
  shipments: [
    { ...createEmptyShipment(SHIPMENT_1), bookIds: [BOOK_1] },
    { ...createEmptyShipment(SHIPMENT_2), bookIds: [BOOK_2] },
  ],
  shipping: "yes",
};

function errorsOf(draft: CreateBookOrderDraft) {
  const parsed = CreateBookOrderInputSchema.safeParse(inputOf(draft));
  return clientDraftErrors({ draft, issues: parsed.error?.issues ?? [], texts });
}

function inputOf({ books, order, shipments }: CreateBookOrderDraft): CreateBookOrderInput {
  return toCreateBookOrderInput({
    books: books.map(({ book, price }) => ({ bookId: book.id, price })),
    order,
    shipments,
  });
}

function shipmentPatched(patch: object): CreateBookOrderDraft {
  const [first, second] = pricedDraft.shipments;
  if (first === undefined || second === undefined) throw new Error("Shipments are missing");
  return { ...pricedDraft, shipments: [first, { ...second, ...patch }] };
}

describe("clientDraftErrors", () => {
  it("finds nothing wrong with a complete draft", () => {
    expect(errorsOf(pricedDraft)).toEqual({});
  });

  it("names the store, the books and the total of an empty draft", () => {
    expect(errorsOf(EMPTY_CREATE_BOOK_ORDER_DRAFT)).toEqual({
      books: "books required",
      storeName: "store required",
      totalAmount: "total required",
    });
  });

  it("points at the shipment that breaks its rule", () => {
    const url = `shipment.${SHIPMENT_2}.trackingUrl`;
    const date = `shipment.${SHIPMENT_2}.expectedDeliveryDate`;
    const books = `shipment.${SHIPMENT_2}.bookIds`;

    expect(errorsOf(shipmentPatched({ trackingUrl: "nova poshta" }))).toEqual({
      [url]: "tracking url",
    });
    expect(errorsOf(shipmentPatched({ expectedDeliveryDate: "2026-03-09" }))).toEqual({
      [date]: "expected before order",
    });
    expect(errorsOf(shipmentPatched({ bookIds: [] }))).toEqual({
      [books]: "shipment books required",
    });
  });

  it("asks for every price in the per-book mode", () => {
    const [first, second] = pricedDraft.books;
    if (first === undefined || second === undefined) throw new Error("Books are missing");

    expect(errorsOf({ ...pricedDraft, books: [first, { ...second, price: "" }] })).toEqual({
      itemPrices: "item prices required",
    });
  });
});

describe("serverDraftErrors", () => {
  it("resolves indexed paths to the book and the shipment and hides them once edited", () => {
    const { errors, isFullyHandled } = serverDraftErrors({
      draft: pricedDraft,
      fieldErrors: [
        { field: "items.1.price", message: "raw" },
        { field: "shipments.1.trackingNumber", message: "raw" },
      ],
      message: "check",
    });
    const price = `bookPrice.${BOOK_2}`;
    const tracking = `shipment.${SHIPMENT_2}.trackingNumber`;

    expect(isFullyHandled).toBe(true);
    expect(standingServerErrors({ draft: pricedDraft, errors })).toEqual({
      [price]: "check",
      [tracking]: "check",
    });
    expect(
      standingServerErrors({ draft: shipmentPatched({ trackingNumber: "TTN-1" }), errors }),
    ).toEqual({ [price]: "check" });
  });

  it("leaves an unknown path to the form banner", () => {
    const rejected = serverDraftErrors({
      draft: pricedDraft,
      fieldErrors: [{ field: "userId", message: "raw" }],
      message: "check",
    });

    expect(rejected).toEqual({ errors: [], isFullyHandled: false });
  });
});

describe("wasOrderCreatedFrom", () => {
  const input = inputOf(pricedDraft);
  const item = { cancelledAt: null, cancelReason: null, orderId: "order-1", receivedAt: null };
  const shipment = {
    cancelledAt: null,
    cancelReason: null,
    createdAt: "2026-03-10T10:00:00.000Z",
    deliveryService: null,
    expectedDeliveryDate: null,
    note: null,
    orderId: "order-1",
    pickupUntil: null,
    receivedAt: null,
    status: "ordered" as const,
    trackingNumber: null,
    trackingUrl: null,
    updatedAt: "2026-03-10T10:00:00.000Z",
  };
  const order: BookOrderView = {
    createdAt: "2026-03-10T10:00:00.000Z",
    currency: "UAH",
    deliveryPrice: null,
    derivedStatus: "active",
    discount: null,
    id: "order-1",
    isFree: false,
    items: [
      { ...item, bookId: BOOK_1, id: "item-1", price: 100, shipmentId: "parcel-1" },
      { ...item, bookId: BOOK_2, id: "item-2", price: 200, shipmentId: "parcel-2" },
    ],
    note: null,
    orderDate: "2026-03-10",
    orderNumber: null,
    shipments: [
      { ...shipment, id: "parcel-1" },
      { ...shipment, id: "parcel-2" },
    ],
    storeName: "Yakaboo",
    totalAmount: 300,
    updatedAt: "2026-03-10T10:00:00.000Z",
  };

  it("recognises the order the input describes", () => {
    expect(wasOrderCreatedFrom({ input, order })).toBe(true);
  });

  it.each<{ name: string; patch: Partial<BookOrderView> }>([
    { name: "another store", patch: { storeName: "КСД" } },
    { name: "another total", patch: { totalAmount: 301 } },
    { name: "a missing book", patch: { items: order.items.slice(0, 1) } },
    { name: "books in one parcel", patch: { shipments: order.shipments.slice(0, 1) } },
  ])("does not mistake an order with $name for it", ({ patch }) => {
    expect(wasOrderCreatedFrom({ input, order: { ...order, ...patch } })).toBe(false);
  });
});
