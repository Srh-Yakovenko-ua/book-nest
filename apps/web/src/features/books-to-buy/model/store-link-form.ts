import type {
  BookStoreLinkView,
  CreateBookStoreLinkInput,
  Currency,
  Nullable,
  UpdateBookStoreLinkInput,
} from "@app/shared";

import {
  DEFAULT_CURRENCY,
  noHtmlTags,
  OwnershipStoreNameSchema,
  OwnershipStoreUrlSchema,
  WISHLIST_INPUT_LIMITS,
} from "@app/shared";
import { z } from "zod";

export const STORE_LINK_CURRENCIES = ["UAH", "USD", "EUR"] as const satisfies readonly Currency[];

export type StoreLinkValues = {
  currency: Currency;
  price: string;
  storeName: string;
  url: string;
};

type StoreLinkMessages = {
  price: string;
  priceMax: string;
  storeNameHtml: string;
  storeNameMax: string;
  storeNameRequired: string;
  url: string;
  urlMax: string;
  urlRequired: string;
};

export function buildStoreLinkSchema(messages: StoreLinkMessages) {
  return z.object({
    currency: z.enum(STORE_LINK_CURRENCIES),
    price: z
      .string()
      .refine(
        (value) => value.trim() === "" || Number(value) > WISHLIST_INPUT_LIMITS.priceMin,
        messages.price,
      )
      .refine(
        (value) => value.trim() === "" || Number(value) <= WISHLIST_INPUT_LIMITS.priceMax,
        messages.priceMax,
      ),
    storeName: z
      .string()
      .refine((value) => value.trim() !== "", messages.storeNameRequired)
      .refine(
        (value) => value.trim().length <= WISHLIST_INPUT_LIMITS.storeNameMax,
        messages.storeNameMax,
      )
      .refine(noHtmlTags, messages.storeNameHtml),
    url: z
      .string()
      .refine((value) => value.trim() !== "", messages.urlRequired)
      .refine((value) => value.trim().length <= WISHLIST_INPUT_LIMITS.storeUrlMax, messages.urlMax)
      .refine(
        (value) =>
          value.trim() === "" ||
          value.trim().length > WISHLIST_INPUT_LIMITS.storeUrlMax ||
          OwnershipStoreUrlSchema.safeParse(value).success,
        messages.url,
      ),
  });
}

export function isStoreLinkSaved({
  link,
  payload,
}: {
  link: BookStoreLinkView | undefined;
  payload: UpdateBookStoreLinkInput;
}): boolean {
  if (link === undefined) return false;
  return (
    (payload.currency === undefined || payload.currency === link.currency) &&
    (payload.price === undefined || payload.price === link.price) &&
    (payload.storeName === undefined || payload.storeName === link.storeName) &&
    (payload.url === undefined || payload.url === link.url)
  );
}

export function storeLinkFormDefaults(link: Nullable<BookStoreLinkView>): StoreLinkValues {
  return {
    currency: link?.currency ?? DEFAULT_CURRENCY,
    price: link?.price == null ? "" : String(link.price),
    storeName: link?.storeName ?? "",
    url: link?.url ?? "",
  };
}

export function storeLinkPatch({
  baseline,
  current,
}: {
  baseline: StoreLinkValues;
  current: StoreLinkValues;
}): Nullable<UpdateBookStoreLinkInput> {
  const saved = toStoreLinkPayload(baseline);
  const next = toStoreLinkPayload(current);
  const isMoneyChanged = next.price !== saved.price || next.currency !== saved.currency;
  const patch: UpdateBookStoreLinkInput = {
    ...(isMoneyChanged ? { currency: next.currency, price: next.price } : {}),
    ...(next.storeName === saved.storeName ? {} : { storeName: next.storeName }),
    ...(next.url === saved.url ? {} : { url: next.url }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toStoreLinkPayload({
  currency,
  price,
  storeName,
  url,
}: StoreLinkValues): CreateBookStoreLinkInput {
  const hasPrice = price.trim() !== "";
  const name = OwnershipStoreNameSchema.safeParse(storeName);
  return {
    currency: hasPrice ? currency : null,
    price: hasPrice ? Number(price) : null,
    storeName: name.success ? name.data : storeName.trim(),
    url: url.trim(),
  };
}
