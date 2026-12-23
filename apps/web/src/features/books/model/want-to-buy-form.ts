import type { Currency, WantToBuyInput } from "@app/shared";

import { noHtmlTags, OwnershipStoreUrlSchema, WISHLIST_INPUT_LIMITS } from "@app/shared";
import { z } from "zod";

export type WantToBuyMessages = {
  currencyRequired: string;
  html: string;
  price: string;
  priceMax: string;
  storeNameMax: string;
  storeNameRequired: string;
  storeRequiredForPrice: string;
  storeUrl: string;
  storeUrlMax: string;
  storeUrlRequired: string;
};

export type WantToBuyValues = {
  currency: "" | Currency;
  expectedPrice: string;
  storeName: string;
  storeUrl: string;
};

export const EMPTY_WANT_TO_BUY_FORM: WantToBuyValues = {
  currency: "",
  expectedPrice: "",
  storeName: "",
  storeUrl: "",
};

export function buildWantToBuyPayload(values: WantToBuyValues): WantToBuyInput {
  const storeName = values.storeName.trim();
  const url = values.storeUrl.trim();
  if (storeName === "" || url === "") return {};
  if (values.expectedPrice.trim() === "" || values.currency === "") {
    return { storeLink: { currency: null, price: null, storeName, url } };
  }
  return {
    storeLink: { currency: values.currency, price: Number(values.expectedPrice), storeName, url },
  };
}

export function buildWantToBuySchema(messages: WantToBuyMessages) {
  return z
    .object({
      currency: z.enum(["", "UAH", "EUR", "USD"]),
      expectedPrice: z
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
        .refine(
          (value) => value.trim().length <= WISHLIST_INPUT_LIMITS.storeNameMax,
          messages.storeNameMax,
        )
        .refine(noHtmlTags, messages.html),
      storeUrl: z
        .string()
        .refine(
          (value) => value.trim().length <= WISHLIST_INPUT_LIMITS.storeUrlMax,
          messages.storeUrlMax,
        )
        .refine(
          (value) =>
            value.trim() === "" ||
            value.trim().length > WISHLIST_INPUT_LIMITS.storeUrlMax ||
            OwnershipStoreUrlSchema.safeParse(value).success,
          messages.storeUrl,
        ),
    })
    .superRefine((values, context) => {
      const hasStoreName = values.storeName.trim() !== "";
      const hasStoreUrl = values.storeUrl.trim() !== "";
      const hasPrice = values.expectedPrice.trim() !== "";
      const report = (path: keyof WantToBuyValues, message: string) =>
        context.addIssue({ code: "custom", message, path: [path] });

      if (hasStoreUrl && !hasStoreName) report("storeName", messages.storeNameRequired);
      if (hasStoreName && !hasStoreUrl) report("storeUrl", messages.storeUrlRequired);
      if (hasPrice && !hasStoreUrl && !hasStoreName) {
        report("storeUrl", messages.storeRequiredForPrice);
      }
      if (hasPrice && values.currency === "") report("currency", messages.currencyRequired);
    });
}

export function isWantToBuyDirty({
  expectedPrice,
  storeName,
  storeUrl,
}: Omit<WantToBuyValues, "currency">): boolean {
  return [expectedPrice, storeName, storeUrl].some((value) => value.trim() !== "");
}
