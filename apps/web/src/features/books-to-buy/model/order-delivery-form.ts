import type { BookStoreLinkView, CreateDeliveryInput } from "@app/shared";

import { DELIVERY_INPUT_LIMITS, noHtmlTags } from "@app/shared";
import { isAfter, isBefore, parseISO } from "date-fns";
import { z } from "zod";

import {
  buildStoreSourceSchema,
  resolveStoreName,
  resolveStorePrice,
  type StoreSourceValue,
} from "@/features/books";

export type OrderDeliveryValues = {
  expectedDeliveryDate: string;
  isFree: boolean;
  orderDate: string;
  store: StoreSourceValue;
};

type OrderDeliveryMessages = {
  expectedBeforeOrder: string;
  orderDateFuture: string;
  orderDateRequired: string;
  price: string;
  priceMax: string;
  priceRequired: string;
  storeNameHtml: string;
  storeNameMax: string;
  storeNameRequired: string;
};

export function buildOrderDeliveryPayload({
  storeLinks,
  values,
}: {
  storeLinks: BookStoreLinkView[];
  values: OrderDeliveryValues;
}): CreateDeliveryInput {
  const price = values.isFree ? null : resolveStorePrice(values.store);
  return {
    currency: values.store.currency,
    isFree: values.isFree,
    orderDate: values.orderDate,
    storeName: resolveStoreName({ storeLinks, value: values.store }),
    ...(values.expectedDeliveryDate === ""
      ? {}
      : { expectedDeliveryDate: values.expectedDeliveryDate }),
    ...(price === null ? {} : { price }),
  };
}

export function buildOrderDeliverySchema({
  messages,
  storeLinks,
  today,
}: {
  messages: OrderDeliveryMessages;
  storeLinks: BookStoreLinkView[];
  today: string;
}) {
  return z
    .object({
      expectedDeliveryDate: z.string(),
      isFree: z.boolean(),
      orderDate: z
        .string()
        .refine((value) => value !== "", messages.orderDateRequired)
        .refine(
          (value) => value === "" || !isAfter(parseISO(value), parseISO(today)),
          messages.orderDateFuture,
        ),
      store: buildStoreSourceSchema({ limits: DELIVERY_INPUT_LIMITS, messages })
        .refine((value) => resolveStoreName({ storeLinks, value }) !== "", {
          message: messages.storeNameRequired,
          path: ["storeName"],
        })
        .refine((value) => noHtmlTags(resolveStoreName({ storeLinks, value })), {
          message: messages.storeNameHtml,
          path: ["storeName"],
        }),
    })
    .superRefine((values, context) => {
      if (
        values.expectedDeliveryDate !== "" &&
        values.orderDate !== "" &&
        isBefore(parseISO(values.expectedDeliveryDate), parseISO(values.orderDate))
      ) {
        context.addIssue({
          code: "custom",
          message: messages.expectedBeforeOrder,
          path: ["expectedDeliveryDate"],
        });
      }
      if (!values.isFree && resolveStorePrice(values.store) === null) {
        context.addIssue({
          code: "custom",
          message: messages.priceRequired,
          path: ["store", "price"],
        });
      }
    });
}

export function isOrderDeliveryDirty({
  opened,
  storeLinks,
  values,
}: {
  opened: OrderDeliveryValues;
  storeLinks: BookStoreLinkView[];
  values: OrderDeliveryValues;
}): boolean {
  const price = resolveStorePrice(values.store);
  return (
    values.isFree !== opened.isFree ||
    values.orderDate !== opened.orderDate ||
    values.expectedDeliveryDate !== opened.expectedDeliveryDate ||
    resolveStoreName({ storeLinks, value: values.store }) !==
      resolveStoreName({ storeLinks, value: opened.store }) ||
    price !== resolveStorePrice(opened.store) ||
    (price !== null && values.store.currency !== opened.store.currency)
  );
}
