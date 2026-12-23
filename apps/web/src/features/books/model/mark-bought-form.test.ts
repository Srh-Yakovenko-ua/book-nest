import type { PurchaseInfoView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { StoreSourceValue } from "./store-source";

import { buildMarkBoughtPayload, isMarkBoughtDraftDirty } from "./mark-bought-form";
import { OTHER_STORE_SOURCE } from "./store-source";

const DAY = "2026-08-02";

const saved: PurchaseInfoView = {
  currency: "UAH",
  expectedPrice: 250,
  note: null,
  purchasedAt: null,
  storeName: "Stored shop",
  storeUrl: null,
};

const openedStore: StoreSourceValue = {
  currency: "UAH",
  price: "250",
  source: OTHER_STORE_SOURCE,
  storeName: "Stored shop",
};

function payloadFor(store: Partial<StoreSourceValue>) {
  return buildMarkBoughtPayload({
    openedStore,
    purchaseInfo: saved,
    storeLinks: [],
    values: { purchasedAt: DAY, store: { ...openedStore, ...store } },
  });
}

describe("buildMarkBoughtPayload", () => {
  it("sends the amount next to a changed currency", () => {
    expect(payloadFor({ currency: "USD" })).toEqual({
      currency: "USD",
      expectedPrice: 250,
      purchasedAt: DAY,
    });
  });

  it("sends no currency with a cleared price", () => {
    expect(payloadFor({ currency: "USD", price: "" })).toEqual({
      expectedPrice: null,
      purchasedAt: DAY,
    });
  });

  it("sends nothing for a currency picked without any price", () => {
    const empty: StoreSourceValue = { ...openedStore, price: "", storeName: "" };

    expect(
      buildMarkBoughtPayload({
        openedStore: empty,
        purchaseInfo: null,
        storeLinks: [],
        values: { purchasedAt: DAY, store: { ...empty, currency: "USD" } },
      }),
    ).toEqual({ purchasedAt: DAY });
  });
});

describe("isMarkBoughtDraftDirty", () => {
  it("is clean when the store name differs only by outer spaces", () => {
    expect(
      isMarkBoughtDraftDirty({
        opened: { purchasedAt: DAY, store: openedStore },
        storeLinks: [],
        values: { purchasedAt: DAY, store: { ...openedStore, storeName: " Stored shop " } },
      }),
    ).toBe(false);
  });
});
