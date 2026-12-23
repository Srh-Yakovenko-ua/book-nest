import type { BookOrderView, CreateBookOrderInput, Nullable } from "@app/shared";
import type { z } from "zod";

import {
  isExpectedNotBeforeOrder,
  ORDER_FINANCIAL_MESSAGES,
  validateOrderInvariant,
} from "@app/shared";

import type { FieldError } from "@/lib/http-client";

import { type FieldIssueMessages, localizeIssue } from "@/lib/localized-issue";

import {
  type CreateBookOrderDraft,
  hasCompleteItemPrices,
  optionalNumber,
  type OrderDraft,
  type ShipmentDraft,
} from "./create-book-order-draft";

const DRAFT_FIELDS = {
  amounts: ["deliveryPrice", "discount", "totalAmount"],
  order: ["currency", "note", "orderDate", "orderNumber", "storeName"],
  shipment: [
    "bookIds",
    "deliveryService",
    "expectedDeliveryDate",
    "note",
    "pickupUntil",
    "trackingNumber",
    "trackingUrl",
  ],
} as const;

const FINANCIAL_MESSAGES: ReadonlySet<string> = new Set(Object.values(ORDER_FINANCIAL_MESSAGES));

export type CreateOrderTexts = {
  booksRequired: string;
  currencyRequired: string;
  expectedBeforeOrder: string;
  itemPricesRequired: string;
  messages: FieldIssueMessages;
  negativeTotal: string;
  orderDateInFuture: string;
  positiveTotal: string;
  shipmentBooksRequired: string;
  storeRequired: string;
  totalRequired: string;
  trackingUrl: string;
};

export type DraftErrors = Readonly<Partial<Record<string, string>>>;

export type DraftServerError = {
  key: string;
  message: string;
  read: (draft: CreateBookOrderDraft) => string;
  rejectedValue: string;
};

export type ShipmentErrorField = (typeof DRAFT_FIELDS.shipment)[number];

type DraftTarget = Pick<DraftServerError, "key" | "read">;

type OrderField = Exclude<keyof OrderDraft, "isFree">;

export const DRAFT_ERROR_KEY = {
  bookPrice: (bookId: string) => `bookPrice.${bookId}`,
  books: "books",
  itemPrices: "itemPrices",
  shipment: ({ field, shipmentId }: { field: ShipmentErrorField; shipmentId: string }) =>
    `shipment.${shipmentId}.${field}`,
} as const;

export function clientDraftErrors({
  draft,
  issues,
  texts,
}: {
  draft: CreateBookOrderDraft;
  issues: readonly z.core.$ZodIssue[];
  texts: CreateOrderTexts;
}): DraftErrors {
  const errors: Partial<Record<string, string>> = {};
  for (const issue of issues) {
    if (FINANCIAL_MESSAGES.has(issue.message)) continue;
    const target = draftTarget({ draft, path: issue.path });
    if (target === null) continue;
    errors[target.key] ??= issueText({ draft, issue, target, texts });
  }
  for (const shipment of draft.shipments) {
    if (isExpectedAfterOrder({ order: draft.order, shipment })) continue;
    const key = DRAFT_ERROR_KEY.shipment({
      field: "expectedDeliveryDate",
      shipmentId: shipment.id,
    });
    errors[key] ??= texts.expectedBeforeOrder;
  }
  const financialError = financialDraftError({ draft, texts });
  if (financialError !== null) errors[financialError.key] ??= financialError.message;
  return errors;
}

export function serverDraftErrors({
  draft,
  fieldErrors,
  message,
}: {
  draft: CreateBookOrderDraft;
  fieldErrors: readonly FieldError[];
  message: string;
}): { errors: DraftServerError[]; isFullyHandled: boolean } {
  const targets = fieldErrors.map(({ field }) => draftTarget({ draft, path: field.split(".") }));
  const errors = targets.flatMap((target) =>
    target === null ? [] : [{ ...target, message, rejectedValue: target.read(draft) }],
  );
  return { errors, isFullyHandled: errors.length > 0 && errors.length === targets.length };
}

export function standingServerErrors({
  draft,
  errors,
}: {
  draft: CreateBookOrderDraft;
  errors: readonly DraftServerError[];
}): DraftErrors {
  return Object.fromEntries(
    errors
      .filter(({ read, rejectedValue }) => read(draft) === rejectedValue)
      .map(({ key, message }) => [key, message]),
  );
}

export function wasOrderCreatedFrom({
  input,
  order,
}: {
  input: CreateBookOrderInput;
  order: BookOrderView;
}): boolean {
  const savedPrices = new Map(order.items.map(({ bookId, price }) => [bookId, price]));
  const shipments = input.shipments ?? [];
  return (
    order.storeName === input.storeName &&
    order.isFree === input.isFree &&
    order.note === (input.note ?? null) &&
    order.orderDate === (input.orderDate ?? null) &&
    order.orderNumber === (input.orderNumber ?? null) &&
    order.deliveryPrice === (input.deliveryPrice ?? null) &&
    order.discount === (input.discount ?? null) &&
    (input.isFree ||
      (order.currency === input.currency && order.totalAmount === (input.totalAmount ?? null))) &&
    savedPrices.size === input.items.length &&
    input.items.every(({ bookId, price }) => savedPrices.get(bookId) === (price ?? null)) &&
    order.shipments.length === shipments.length &&
    shipments.every((shipment) =>
      order.shipments.some((saved) => {
        const savedBookIds = order.items
          .filter(({ shipmentId }) => shipmentId === saved.id)
          .map(({ bookId }) => bookId);
        return (
          savedBookIds.length === shipment.bookIds.length &&
          savedBookIds.every((bookId) => shipment.bookIds.includes(bookId)) &&
          saved.expectedDeliveryDate === (shipment.expectedDeliveryDate ?? null) &&
          saved.note === (shipment.note ?? null) &&
          saved.pickupUntil === (shipment.pickupUntil ?? null) &&
          saved.trackingNumber === (shipment.trackingNumber ?? null) &&
          saved.trackingUrl === (shipment.trackingUrl ?? null)
        );
      }),
    )
  );
}

function bookTarget({
  draft,
  path: [, index, field],
}: {
  draft: CreateBookOrderDraft;
  path: readonly PropertyKey[];
}): DraftTarget {
  const bookId = draft.books[Number(index)]?.book.id;
  const showsPrices = !draft.order.isFree && draft.financialMode === "items";
  if (field === "price" && bookId !== undefined && showsPrices) {
    return {
      key: DRAFT_ERROR_KEY.bookPrice(bookId),
      read: ({ books }) => books.find(({ book }) => book.id === bookId)?.price ?? "",
    };
  }
  return {
    key: DRAFT_ERROR_KEY.books,
    read: ({ books }) => books.map(({ book }) => book.id).join(),
  };
}

function draftTarget({
  draft,
  path,
}: {
  draft: CreateBookOrderDraft;
  path: readonly PropertyKey[];
}): Nullable<DraftTarget> {
  const [root] = path;
  if (root === "items") return bookTarget({ draft, path });
  if (root === "shipments") return shipmentTarget({ draft, path });
  const field = [...DRAFT_FIELDS.order, ...DRAFT_FIELDS.amounts].find((name) => name === root);
  if (field === undefined || !isOrderFieldShown({ draft, field })) return null;
  return { key: field, read: ({ order }) => order[field] };
}

function financialDraftError({
  draft: { books, financialMode, order },
  texts,
}: {
  draft: CreateBookOrderDraft;
  texts: CreateOrderTexts;
}): Nullable<{ key: string; message: string }> {
  const isPerBook = !order.isFree && financialMode === "items";
  if (isPerBook && books.length === 0) return null;
  if (isPerBook && !hasCompleteItemPrices(books)) {
    return { key: DRAFT_ERROR_KEY.itemPrices, message: texts.itemPricesRequired };
  }
  const totalKey = isPerBook ? DRAFT_ERROR_KEY.itemPrices : "totalAmount";
  const { error } = validateOrderInvariant({
    currency: order.currency === "" ? null : order.currency,
    deliveryPrice: optionalNumber(order.deliveryPrice),
    discount: optionalNumber(order.discount),
    isFree: order.isFree,
    itemPrices: books.map(({ price }) => optionalNumber(price)),
    totalAmount: optionalNumber(order.totalAmount),
  });
  switch (error) {
    case ORDER_FINANCIAL_MESSAGES.currencyRequired:
      return { key: "currency", message: texts.currencyRequired };
    case ORDER_FINANCIAL_MESSAGES.negativeTotal:
      return { key: "discount", message: texts.negativeTotal };
    case ORDER_FINANCIAL_MESSAGES.paidOrderNeedsPositiveTotal:
      return { key: totalKey, message: texts.positiveTotal };
    case ORDER_FINANCIAL_MESSAGES.unknownTotal:
      return { key: totalKey, message: texts.totalRequired };
    default:
      return null;
  }
}

function isExpectedAfterOrder({
  order: { orderDate },
  shipment: { expectedDeliveryDate },
}: {
  order: OrderDraft;
  shipment: ShipmentDraft;
}): boolean {
  if (orderDate === "" || expectedDeliveryDate === "") return true;
  return isExpectedNotBeforeOrder({ expectedDeliveryDate, orderDate });
}

function isOrderFieldShown({
  draft: { financialMode, order },
  field,
}: {
  draft: CreateBookOrderDraft;
  field: OrderField;
}): boolean {
  if (field === "totalAmount") return !order.isFree && financialMode === "total";
  return !order.isFree || (field !== "deliveryPrice" && field !== "discount");
}

function issueText({
  draft,
  issue,
  target,
  texts,
}: {
  draft: CreateBookOrderDraft;
  issue: z.core.$ZodIssue;
  target: DraftTarget;
  texts: CreateOrderTexts;
}): string {
  if (target.key === DRAFT_ERROR_KEY.books && draft.books.length === 0) return texts.booksRequired;
  if (target.key === "orderDate" && issue.code === "custom") return texts.orderDateInFuture;
  const field = issue.path.at(-1);
  if (field === "bookIds" && issue.code === "too_small") return texts.shipmentBooksRequired;
  return localizeIssue({
    issue,
    messages: texts.messages,
    overrides: {
      storeName: { required: texts.storeRequired },
      ...(field === "trackingUrl"
        ? { [issue.path.join(".")]: { invalid: texts.trackingUrl } }
        : {}),
    },
    values: {
      ...draft.order,
      items: draft.books.map(({ book, price }) => ({ bookId: book.id, price })),
      shipments: draft.shipments,
    },
  });
}

function shipmentTarget({
  draft,
  path: [, index, name],
}: {
  draft: CreateBookOrderDraft;
  path: readonly PropertyKey[];
}): Nullable<DraftTarget> {
  const shipmentId = draft.shipments[Number(index)]?.id;
  const field = DRAFT_FIELDS.shipment.find((candidate) => candidate === name);
  if (index === undefined || shipmentId === undefined || field === undefined) return null;
  if (field === "bookIds" && draft.books.length === 0) return bookTarget({ draft, path: [] });
  return {
    key: DRAFT_ERROR_KEY.shipment({ field, shipmentId }),
    read: ({ shipments }) => String(shipments.find(({ id }) => id === shipmentId)?.[field] ?? ""),
  };
}
