import type {
  BookStoreLinkView,
  BookView,
  Currency,
  MarkBoughtInput,
  Nullable,
  PurchaseInfoView,
} from "@app/shared";

import { noHtmlTags, OwnershipStoreNameSchema, PURCHASE_INPUT_LIMITS } from "@app/shared";
import { isAfter, parseISO } from "date-fns";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";

import type { StoreSourceMessages, StoreSourceValue } from "./store-source";

import { buildStoreSourceSchema, resolveStoreName, resolveStorePrice } from "./store-source";

export type MarkBoughtValues = {
  purchasedAt: string;
  store: StoreSourceValue;
};

type MarkBoughtSchemaOptions = {
  messages: StoreSourceMessages & {
    purchaseDateFuture: string;
    purchaseDateRequired: string;
    storeNameHtml: string;
  };
  storeLinks: BookStoreLinkView[];
  today: string;
};

type Purchase = {
  currency: Nullable<Currency>;
  price: Nullable<number>;
  storeName: Nullable<string>;
};

export function buildMarkBoughtPayload({
  openedStore,
  purchaseInfo,
  storeLinks,
  values,
}: {
  openedStore: StoreSourceValue;
  purchaseInfo: Nullable<PurchaseInfoView>;
  storeLinks: BookStoreLinkView[];
  values: MarkBoughtValues;
}): MarkBoughtInput {
  const chosen = resolvePurchase({ store: values.store, storeLinks });
  const opened = resolvePurchase({ store: openedStore, storeLinks });
  const saved: Purchase = {
    currency: purchaseInfo?.currency ?? null,
    price: purchaseInfo?.expectedPrice ?? null,
    storeName: canonicalStoreName(purchaseInfo?.storeName ?? ""),
  };
  const payload: MarkBoughtInput = { purchasedAt: values.purchasedAt };

  if (chosen.storeName === null) {
    if (saved.storeName !== null || opened.storeName !== null) payload.storeName = null;
  } else if (chosen.storeName !== saved.storeName) payload.storeName = chosen.storeName;

  if (chosen.price === null) {
    if (saved.price !== null || opened.price !== null) payload.expectedPrice = null;
  } else if (chosen.price !== saved.price || chosen.currency !== saved.currency) {
    payload.currency = chosen.currency;
    payload.expectedPrice = chosen.price;
  }

  return payload;
}

export function buildMarkBoughtSchema({ messages, storeLinks, today }: MarkBoughtSchemaOptions) {
  return z.object({
    purchasedAt: z
      .string()
      .refine((value) => value.length > 0, messages.purchaseDateRequired)
      .refine(
        (value) => value.length === 0 || !isAfter(parseISO(value), parseISO(today)),
        messages.purchaseDateFuture,
      ),
    store: buildStoreSourceSchema({ limits: PURCHASE_INPUT_LIMITS, messages }).refine(
      (store) => isStoreLinkChosen({ store, storeLinks }) || noHtmlTags(store.storeName),
      { message: messages.storeNameHtml, path: ["storeName"] },
    ),
  });
}

export function isMarkBoughtDraftDirty({
  opened,
  storeLinks,
  values,
}: {
  opened: MarkBoughtValues;
  storeLinks: BookStoreLinkView[];
  values: MarkBoughtValues;
}): boolean {
  const before = resolvePurchase({ store: opened.store, storeLinks });
  const now = resolvePurchase({ store: values.store, storeLinks });
  return (
    values.purchasedAt !== opened.purchasedAt ||
    now.price !== before.price ||
    (now.price !== null && now.currency !== before.currency) ||
    now.storeName !== before.storeName
  );
}

export function isMarkBoughtSaved({
  book,
  payload,
}: {
  book: Pick<BookView, "ownershipStatus" | "purchaseInfo">;
  payload: MarkBoughtInput;
}): boolean {
  const { currency, expectedPrice, purchasedAt, storeName } = payload;
  const { purchaseInfo } = book;
  return (
    book.ownershipStatus === "owned" &&
    (purchasedAt === undefined || purchaseInfo?.purchasedAt === purchasedAt) &&
    (currency === undefined || (purchaseInfo?.currency ?? null) === currency) &&
    (expectedPrice === undefined || (purchaseInfo?.expectedPrice ?? null) === expectedPrice) &&
    (storeName === undefined || (purchaseInfo?.storeName ?? null) === storeName)
  );
}

export function isStoreLinkChosen({
  store,
  storeLinks,
}: {
  store: StoreSourceValue;
  storeLinks: BookStoreLinkView[];
}): boolean {
  return storeLinks.some((link) => link.id === store.source);
}

function canonicalStoreName(value: string): Nullable<string> {
  const parsed = OwnershipStoreNameSchema.safeParse(value);
  return emptyToNull(parsed.success ? parsed.data : value);
}

function resolvePurchase({
  store,
  storeLinks,
}: {
  store: StoreSourceValue;
  storeLinks: BookStoreLinkView[];
}): Purchase {
  return {
    currency: store.currency,
    price: resolveStorePrice(store),
    storeName: canonicalStoreName(resolveStoreName({ storeLinks, value: store })),
  };
}
