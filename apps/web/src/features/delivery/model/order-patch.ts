import type { BookOrderView, Nullable, UpdateBookOrderInput } from "@app/shared";

import {
  ORDER_FINANCIAL_MESSAGES,
  UpdateBookOrderInputSchema,
  validateOrderInvariant,
} from "@app/shared";
import { z } from "zod";

import { type FieldIssueMessages, localizeIssue } from "@/lib/localized-issue";

import { canonicalText } from "./canonical-text";
import { optionalNumber, type OrderDraft } from "./create-book-order-draft";

const ORDER_FIELDS = {
  amounts: ["deliveryPrice", "discount", "totalAmount"],
  text: ["note", "orderDate", "orderNumber"],
} as const;

export type EditOrderTexts = {
  currencyRequired: string;
  messages: FieldIssueMessages;
  negativeTotal: string;
  orderDateFuture: string;
  positiveTotal: string;
  storeRequired: string;
  totalRequired: string;
};

type EditOrderIssue = { field: keyof OrderDraft; message: string };

type ItemPrices = readonly Nullable<number>[];

type OrderEdit = { baseline: OrderDraft; current: OrderDraft; itemPrices: ItemPrices };

export function buildEditOrderSchema({
  baseline,
  itemPrices,
  texts,
}: {
  baseline: OrderDraft;
  itemPrices: ItemPrices;
  texts: EditOrderTexts;
}) {
  return z.custom<OrderDraft>().superRefine((current, context) => {
    for (const { field, message } of editOrderIssues({ baseline, current, itemPrices, texts })) {
      context.addIssue({ code: "custom", message, path: [field] });
    }
  });
}

export function hasOrderAmounts({
  deliveryPrice,
  discount,
  totalAmount,
}: Pick<OrderDraft, (typeof ORDER_FIELDS.amounts)[number]>): boolean {
  return [deliveryPrice, discount, totalAmount].some((amount) => amount.trim() !== "");
}

export function isOrderDraftField(field: string): field is keyof OrderDraft {
  return (
    field === "currency" ||
    field === "isFree" ||
    field === "storeName" ||
    ORDER_FIELDS.amounts.some((name) => name === field) ||
    ORDER_FIELDS.text.some((name) => name === field)
  );
}

export function isTotalCalculated(itemPrices: ItemPrices): boolean {
  return itemPrices.length > 0 && itemPrices.every((price) => price !== null);
}

export function orderFinancials({
  itemPrices,
  order,
}: {
  itemPrices: ItemPrices;
  order: OrderDraft;
}) {
  const { currency, isFree } = order;
  return validateOrderInvariant({
    currency: currency === "" ? null : currency,
    deliveryPrice: isFree ? null : optionalNumber(order.deliveryPrice),
    discount: isFree ? null : optionalNumber(order.discount),
    isFree,
    itemPrices: isFree ? [] : [...itemPrices],
    totalAmount: isFree || isTotalCalculated(itemPrices) ? null : optionalNumber(order.totalAmount),
  });
}

export function orderFormValues(order: BookOrderView): OrderDraft {
  return {
    currency: order.currency ?? "",
    deliveryPrice: amountText(order.deliveryPrice),
    discount: amountText(order.discount),
    isFree: order.isFree,
    note: order.note ?? "",
    orderDate: order.orderDate ?? "",
    orderNumber: order.orderNumber ?? "",
    storeName: order.storeName,
    totalAmount: order.isFree ? "" : amountText(order.totalAmount),
  };
}

export function orderPatch({ baseline, current, itemPrices }: OrderEdit): UpdateBookOrderInput {
  const patch: UpdateBookOrderInput = {};
  const storeName = canonicalStoreName(current);
  if (storeName !== canonicalStoreName(baseline)) patch.storeName = storeName;
  for (const field of ORDER_FIELDS.text) {
    const schema = UpdateBookOrderInputSchema.shape[field];
    const next = canonicalText({ schema, value: current[field] });
    if (next !== canonicalText({ schema, value: baseline[field] })) patch[field] = next;
  }
  return { ...patch, ...moneyPatch({ baseline, current, itemPrices }) };
}

export function touchesMoney(patch: UpdateBookOrderInput): boolean {
  return (
    patch.currency !== undefined ||
    patch.isFree !== undefined ||
    ORDER_FIELDS.amounts.some((field) => patch[field] !== undefined)
  );
}

function amountText(amount: Nullable<number>): string {
  return amount === null ? "" : String(amount);
}

function canonicalStoreName({ storeName }: OrderDraft): string {
  const schema = UpdateBookOrderInputSchema.shape.storeName;
  return canonicalText({ schema, value: storeName }) ?? "";
}

function editOrderIssues({
  baseline,
  current,
  itemPrices,
  texts,
}: OrderEdit & { texts: EditOrderTexts }): EditOrderIssue[] {
  const patch = orderPatch({ baseline, current, itemPrices });
  const parsed = UpdateBookOrderInputSchema.safeParse(patch);
  const issues: EditOrderIssue[] = [];
  for (const issue of parsed.error?.issues ?? []) {
    const field = String(issue.path[0]);
    if (!isOrderDraftField(field)) continue;
    issues.push({
      field,
      message:
        field === "orderDate" && issue.code === "custom"
          ? texts.orderDateFuture
          : localizeIssue({
              issue,
              messages: texts.messages,
              overrides: { storeName: { required: texts.storeRequired } },
              values: current,
            }),
    });
  }
  if (!touchesMoney(patch)) return issues;
  const financialIssue = toFinancialIssue({ current, itemPrices, texts });
  return financialIssue === null ? issues : [...issues, financialIssue];
}

function moneyPatch({ baseline, current, itemPrices }: OrderEdit): UpdateBookOrderInput {
  const patch: UpdateBookOrderInput = {};
  const isCurrencyChanged = current.currency !== baseline.currency;
  if (current.isFree !== baseline.isFree) patch.isFree = current.isFree;
  if (!current.isFree) {
    for (const field of ORDER_FIELDS.amounts) {
      if (field === "totalAmount" && isTotalCalculated(itemPrices)) continue;
      const amount = optionalNumber(current[field]);
      const isChanged = amount !== optionalNumber(baseline[field]);
      if (isChanged || (isCurrencyChanged && amount !== null)) patch[field] = amount;
    }
  }
  const isCurrencySent = isCurrencyChanged || (!current.isFree && touchesMoney(patch));
  if (isCurrencySent && current.currency !== "") patch.currency = current.currency;
  return patch;
}

function toFinancialIssue({
  current,
  itemPrices,
  texts,
}: {
  current: OrderDraft;
  itemPrices: ItemPrices;
  texts: EditOrderTexts;
}): Nullable<EditOrderIssue> {
  const amountField = isTotalCalculated(itemPrices) ? "discount" : "totalAmount";
  switch (orderFinancials({ itemPrices, order: current }).error) {
    case null:
      return null;
    case ORDER_FINANCIAL_MESSAGES.currencyRequired:
      return { field: "currency", message: texts.currencyRequired };
    case ORDER_FINANCIAL_MESSAGES.negativeTotal:
      return { field: "discount", message: texts.negativeTotal };
    case ORDER_FINANCIAL_MESSAGES.paidOrderNeedsPositiveTotal:
      return { field: amountField, message: texts.positiveTotal };
    case ORDER_FINANCIAL_MESSAGES.unknownTotal:
      return { field: amountField, message: texts.totalRequired };
    default:
      return { field: amountField, message: texts.messages.invalid };
  }
}
