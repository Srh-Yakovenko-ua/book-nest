import { describe, expect, it } from "vitest";

import type { FieldIssueMessages } from "@/lib/localized-issue";

import type { OrderDraft } from "./create-book-order-draft";

import { buildEditOrderSchema, orderPatch } from "./order-patch";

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
  currencyRequired: "currency required",
  messages,
  negativeTotal: "negative total",
  orderDateFuture: "future date",
  positiveTotal: "positive total",
  storeRequired: "store required",
  totalRequired: "total required",
};

const baseline: OrderDraft = {
  currency: "UAH",
  deliveryPrice: "60",
  discount: "",
  isFree: false,
  note: "Gift",
  orderDate: "2026-08-01",
  orderNumber: "QA-1",
  storeName: "Yakaboo",
  totalAmount: "480",
};

function issuesOf({
  current,
  itemPrices = [],
  stored = baseline,
}: {
  current: Partial<OrderDraft>;
  itemPrices?: (null | number)[];
  stored?: OrderDraft;
}) {
  const parsed = buildEditOrderSchema({ baseline: stored, itemPrices, texts }).safeParse({
    ...stored,
    ...current,
  });
  return (parsed.error?.issues ?? []).map(({ message, path }) => ({ field: path[0], message }));
}

function patchOf(current: Partial<OrderDraft>, itemPrices: (null | number)[] = []) {
  return orderPatch({ baseline, current: { ...baseline, ...current }, itemPrices });
}

describe("orderPatch", () => {
  it.each<{ current: Partial<OrderDraft>; expected: object; name: string }>([
    { current: {}, expected: {}, name: "nothing for an untouched order" },
    {
      current: { storeName: "  Yakaboo ", totalAmount: "480.00" },
      expected: {},
      name: "nothing for a value that only looks different",
    },
    { current: { note: "Later" }, expected: { note: "Later" }, name: "a note alone" },
    {
      current: { note: " ", orderDate: "" },
      expected: { note: null, orderDate: null },
      name: "null for cleared fields",
    },
    {
      current: { deliveryPrice: "" },
      expected: { currency: "UAH", deliveryPrice: null },
      name: "a changed amount with its currency",
    },
    {
      current: { currency: "EUR" },
      expected: { currency: "EUR", deliveryPrice: 60, totalAmount: 480 },
      name: "a changed currency with its amounts",
    },
    {
      current: { deliveryPrice: "", isFree: true, totalAmount: "" },
      expected: { isFree: true },
      name: "only the flag of an order that became free",
    },
  ])("sends $name", ({ current, expected }) => {
    expect(patchOf(current)).toEqual(expected);
  });

  it("leaves out a total the server calculates from the book prices", () => {
    expect(patchOf({ discount: "20", totalAmount: "1" }, [100, 50])).toEqual({
      currency: "UAH",
      discount: 20,
    });
  });
});

describe("buildEditOrderSchema", () => {
  it("does not judge stored amounts when only the note changed", () => {
    const stored: OrderDraft = { ...baseline, currency: "", totalAmount: "" };

    expect(issuesOf({ current: { note: "Later" }, stored })).toEqual([]);
  });

  it.each<{ current: Partial<OrderDraft>; expected: object; itemPrices?: number[] }>([
    { current: { storeName: " " }, expected: { field: "storeName", message: "store required" } },
    {
      current: { totalAmount: "" },
      expected: { field: "totalAmount", message: "total required" },
    },
    {
      current: { totalAmount: "0" },
      expected: { field: "totalAmount", message: "positive total" },
    },
    {
      current: { discount: "500" },
      expected: { field: "discount", message: "negative total" },
      itemPrices: [100],
    },
  ])("reports $expected", ({ current, expected, itemPrices }) => {
    expect(issuesOf({ current, itemPrices })).toEqual([expected]);
  });

  it("asks for the currency once an amount of an order without one changes", () => {
    const stored: OrderDraft = { ...baseline, currency: "" };

    expect(issuesOf({ current: { totalAmount: "500" }, stored })).toEqual([
      { field: "currency", message: "currency required" },
    ]);
  });
});
