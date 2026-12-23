import { describe, expect, it } from "vitest";

import { BadRequestError } from "../../../core/exceptions/errors.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { computeOwnershipChange } from "./ownership-transition.js";

const DATE = "2026-02-01";
const PARSED_DATE = new Date("2026-02-01T00:00:00.000Z");
const NOW = new Date("2026-02-01T09:15:00.000Z");
const STORED_PURCHASE = { currency: "UAH", expectedPrice: new Prisma.Decimal("299.99") };
const LEGACY_PURCHASE = { ...STORED_PURCHASE, currency: null };
const LEGACY_ZERO_PURCHASE = { currency: null, expectedPrice: new Prisma.Decimal(0) };
const CURRENCY_WITHOUT_PRICE = { currency: "UAH", expectedPrice: null };

type MarkBoughtTransition = Extract<
  Parameters<typeof computeOwnershipChange>[0],
  { kind: "mark-bought" }
>;

function markBought(
  fields: MarkBoughtTransition["fields"],
  storedPurchase: MarkBoughtTransition["storedPurchase"] = STORED_PURCHASE,
) {
  return computeOwnershipChange({
    current: "want_to_buy",
    date: DATE,
    fields,
    kind: "mark-bought",
    now: NOW,
    storedPurchase,
  }).purchaseInfo;
}

describe("computeOwnershipChange mark-owned", () => {
  it("sets the ownership status to owned and deletes any purchase row", () => {
    const patch = computeOwnershipChange({ current: "none", kind: "mark-owned", now: NOW });

    expect(patch).toEqual({ book: { ownershipStatus: "owned" }, purchaseInfo: "delete" });
  });
});

describe("computeOwnershipChange remove-owned", () => {
  it("sets the ownership status back to none and deletes the purchase row", () => {
    const patch = computeOwnershipChange({ current: "owned", kind: "remove-owned", now: NOW });

    expect(patch).toEqual({ book: { ownershipStatus: "none" }, purchaseInfo: "delete" });
  });
});

describe("computeOwnershipChange remove-from-wishlist", () => {
  it("sets the ownership status back to none and deletes the purchase row like remove-owned", () => {
    const patch = computeOwnershipChange({
      current: "want_to_buy",
      kind: "remove-from-wishlist",
      now: NOW,
    });

    expect(patch).toEqual(
      computeOwnershipChange({ current: "want_to_buy", kind: "remove-owned", now: NOW }),
    );
    expect(patch).toEqual({
      book: { ownershipStatus: "none", wishlistAddedAt: null },
      purchaseInfo: "delete",
    });
  });
});

describe("computeOwnershipChange mark-bought", () => {
  it("sets ownership to owned and stamps the purchase date without touching other fields", () => {
    const patch = computeOwnershipChange({
      current: "want_to_buy",
      date: DATE,
      fields: {},
      kind: "mark-bought",
      now: NOW,
      storedPurchase: null,
    });

    expect(patch).toEqual({
      book: { ownershipStatus: "owned", wishlistAddedAt: null },
      purchaseInfo: { purchasedAt: PARSED_DATE },
    });
  });

  it("carries store, price, and currency alongside the purchase date and no other keys", () => {
    const patch = computeOwnershipChange({
      current: "want_to_buy",
      date: DATE,
      fields: { currency: "UAH", expectedPrice: 249.5, storeName: "Yakaboo" },
      kind: "mark-bought",
      now: NOW,
      storedPurchase: null,
    });

    expect(patch.purchaseInfo).toEqual({
      currency: "UAH",
      expectedPrice: 249.5,
      purchasedAt: PARSED_DATE,
      storeName: "Yakaboo",
    });
  });

  it("propagates explicit nulls for the provided fields", () => {
    const patch = computeOwnershipChange({
      current: "want_to_buy",
      date: DATE,
      fields: { currency: null, expectedPrice: null, storeName: null },
      kind: "mark-bought",
      now: NOW,
      storedPurchase: null,
    });

    expect(patch.purchaseInfo).toEqual({
      currency: null,
      expectedPrice: null,
      purchasedAt: PARSED_DATE,
      storeName: null,
    });
  });

  it("includes only the single provided field next to the purchase date", () => {
    const patch = computeOwnershipChange({
      current: "want_to_buy",
      date: DATE,
      fields: { currency: "EUR" },
      kind: "mark-bought",
      now: NOW,
      storedPurchase: null,
    });

    expect(patch.purchaseInfo).toEqual({ currency: "EUR", purchasedAt: PARSED_DATE });
  });
});

describe("computeOwnershipChange mark-bought over a stored purchase", () => {
  it("leaves every omitted field out of the write", () => {
    expect(markBought({})).toStrictEqual({ purchasedAt: PARSED_DATE });
  });

  it.each([
    { label: "a stored pair", price: 180.5, stored: STORED_PURCHASE },
    { label: "a stored pair for a zero price", price: 0, stored: STORED_PURCHASE },
    { label: "a stored currency without an amount", price: 180.5, stored: CURRENCY_WITHOUT_PRICE },
  ])("writes the currency of $label next to an incoming price", ({ price, stored }) => {
    expect(markBought({ expectedPrice: price }, stored)).toStrictEqual({
      currency: "UAH",
      expectedPrice: price,
      purchasedAt: PARSED_DATE,
    });
  });

  it("writes a zero price as a price instead of clearing it", () => {
    expect(markBought({ currency: "EUR", expectedPrice: 0 })).toStrictEqual({
      currency: "EUR",
      expectedPrice: 0,
      purchasedAt: PARSED_DATE,
    });
  });

  it("clears the currency together with the price", () => {
    const cleared = { currency: null, expectedPrice: null, purchasedAt: PARSED_DATE };

    expect(markBought({ expectedPrice: null })).toStrictEqual(cleared);
    expect(markBought({ currency: "EUR", expectedPrice: null })).toStrictEqual(cleared);
  });

  it("does not re-denominate the stored amount when the currency arrives alone", () => {
    expect(markBought({ currency: "EUR" })).toStrictEqual({ purchasedAt: PARSED_DATE });
    expect(markBought({ currency: null })).toStrictEqual({ purchasedAt: PARSED_DATE });
  });

  it("accepts a lone currency when the stored amount has none yet", () => {
    expect(markBought({ currency: "UAH" }, LEGACY_PURCHASE)).toStrictEqual({
      currency: "UAH",
      purchasedAt: PARSED_DATE,
    });
  });

  it("clears a legacy amount without asking for its currency", () => {
    expect(markBought({ expectedPrice: null }, LEGACY_PURCHASE)).toStrictEqual({
      currency: null,
      expectedPrice: null,
      purchasedAt: PARSED_DATE,
    });
  });

  it("clears only the store name on an explicit null", () => {
    expect(markBought({ storeName: null })).toStrictEqual({
      purchasedAt: PARSED_DATE,
      storeName: null,
    });
  });
});

describe("computeOwnershipChange mark-bought without an effective currency", () => {
  it.each<{
    fields: MarkBoughtTransition["fields"];
    label: string;
    stored: MarkBoughtTransition["storedPurchase"];
  }>([
    {
      fields: { expectedPrice: 180.5 },
      label: "a new price with no stored purchase",
      stored: null,
    },
    { fields: { expectedPrice: 0 }, label: "a zero price with no stored purchase", stored: null },
    {
      fields: { expectedPrice: 180.5 },
      label: "a new price over a legacy amount",
      stored: LEGACY_PURCHASE,
    },
    {
      fields: { currency: null, expectedPrice: 180.5 },
      label: "an explicit null currency next to a price over a stored pair",
      stored: STORED_PURCHASE,
    },
    {
      fields: { currency: null, expectedPrice: 0 },
      label: "an explicit null currency next to a zero price",
      stored: STORED_PURCHASE,
    },
    { fields: {}, label: "an untouched legacy amount", stored: LEGACY_PURCHASE },
    { fields: {}, label: "an untouched legacy zero amount", stored: LEGACY_ZERO_PURCHASE },
    {
      fields: { currency: null },
      label: "an explicit null currency for a legacy amount",
      stored: LEGACY_PURCHASE,
    },
  ])("rejects $label with an error on the currency field", ({ fields, stored }) => {
    const change = () => markBought(fields, stored);

    expect(change).toThrow(BadRequestError);
    expect(change).toThrow(
      expect.objectContaining({ fields: [expect.objectContaining({ field: "currency" })] }),
    );
  });
});

describe("computeOwnershipChange want-to-buy", () => {
  it("only sets the ownership status and leaves purchase info alone", () => {
    const patch = computeOwnershipChange({ current: "none", kind: "want-to-buy", now: NOW });

    expect(patch).toEqual({ book: { ownershipStatus: "want_to_buy", wishlistAddedAt: NOW } });
  });

  it("does not stamp a purchase date", () => {
    const patch = computeOwnershipChange({ current: "none", kind: "want-to-buy", now: NOW });

    expect(patch.purchaseInfo).toBeUndefined();
  });
});

describe("computeOwnershipChange wishlist stamp", () => {
  it("stamps the wishlist date when the transition enters want_to_buy", () => {
    const patch = computeOwnershipChange({ current: "none", kind: "want-to-buy", now: NOW });

    expect(patch.book).toEqual({ ownershipStatus: "want_to_buy", wishlistAddedAt: NOW });
  });

  it("clears the wishlist date when the transition leaves want_to_buy", () => {
    const patch = computeOwnershipChange({ current: "want_to_buy", kind: "mark-owned", now: NOW });

    expect(patch.book).toEqual({ ownershipStatus: "owned", wishlistAddedAt: null });
  });

  it("omits the wishlist date when the transition neither enters nor leaves want_to_buy", () => {
    const patch = computeOwnershipChange({ current: "owned", kind: "remove-owned", now: NOW });

    expect(patch.book).not.toHaveProperty("wishlistAddedAt");
  });
});
