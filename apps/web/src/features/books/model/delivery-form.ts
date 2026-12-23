import type {
  CreateDeliveryInput,
  Currency,
  DeliveryView,
  Nullable,
  UpdateDeliveryInput,
} from "@app/shared";

import {
  DEFAULT_CURRENCY,
  DELIVERY_INPUT_LIMITS,
  noHtmlTags,
  UpdateDeliveryInputSchema,
} from "@app/shared";
import { isAfter, isBefore, parseISO } from "date-fns";
import { z } from "zod";

import { emptyToNull } from "@/lib/empty-to-null";
import { ISO_DAY } from "@/lib/iso-day";

import { STORE_SOURCE_CURRENCIES } from "./store-source";

const DELIVERY_TEXT = {
  optional: [
    "deliveryService",
    "expectedDeliveryDate",
    "note",
    "orderNumber",
    "trackingNumber",
    "trackingUrl",
  ],
  required: ["orderDate", "storeName"],
} as const;

const DELIVERY_TEXT_FIELDS = [...DELIVERY_TEXT.optional, ...DELIVERY_TEXT.required] as const;

export type DeliveryFormValues = Record<DeliveryTextField, string> & {
  currency: Currency;
  isFree: boolean;
  price: string;
};

type DeliveryFormMessages = {
  dateInvalid: string;
  expectedBeforeOrder: string;
  html: string;
  noteMax: string;
  orderDateFuture: string;
  orderDateRequired: string;
  orderNumberMax: string;
  price: string;
  priceMax: string;
  priceRequired: string;
  serviceMax: string;
  serviceMin: string;
  storeNameMax: string;
  storeNameRequired: string;
  trackingNumberMax: string;
  trackingUrl: string;
  trackingUrlMax: string;
};

type DeliveryTextField = (typeof DELIVERY_TEXT_FIELDS)[number];

export function buildDeliverySchema({
  messages,
  saved,
  today,
}: {
  messages: DeliveryFormMessages;
  saved: Nullable<DeliveryFormValues>;
  today: string;
}) {
  const withoutHtml = () => z.string().refine(noHtmlTags, messages.html);
  const isDay = (value: string) => value === "" || ISO_DAY.pattern.test(value);
  const isLeftBlank = (field: "orderDate" | "price" | "storeName") =>
    saved !== null && saved[field].trim() === "";

  return z
    .object({
      currency: z.enum(STORE_SOURCE_CURRENCIES),
      deliveryService: withoutHtml()
        .refine(
          (value) => value.trim().length <= DELIVERY_INPUT_LIMITS.serviceMax,
          messages.serviceMax,
        )
        .refine(
          (value) =>
            value.trim().length === 0 || value.trim().length >= DELIVERY_INPUT_LIMITS.serviceMin,
          messages.serviceMin,
        ),
      expectedDeliveryDate: z.string().refine(isDay, messages.dateInvalid),
      isFree: z.boolean(),
      note: withoutHtml().max(DELIVERY_INPUT_LIMITS.noteMax, messages.noteMax),
      orderDate: z
        .string()
        .refine((value) => value !== "" || isLeftBlank("orderDate"), messages.orderDateRequired)
        .refine(isDay, messages.dateInvalid)
        .refine(
          (value) => value === "" || !isAfter(parseISO(value), parseISO(today)),
          messages.orderDateFuture,
        ),
      orderNumber: withoutHtml().max(DELIVERY_INPUT_LIMITS.orderNumberMax, messages.orderNumberMax),
      price: z
        .string()
        .refine(
          (value) =>
            value.trim() === "" ||
            value === saved?.price ||
            Number(value) > DELIVERY_INPUT_LIMITS.priceMin,
          messages.price,
        )
        .refine(
          (value) => value.trim() === "" || Number(value) <= DELIVERY_INPUT_LIMITS.priceMax,
          messages.priceMax,
        ),
      storeName: withoutHtml()
        .refine(
          (value) => value.trim() !== "" || isLeftBlank("storeName"),
          messages.storeNameRequired,
        )
        .refine(
          (value) => value.trim().length <= DELIVERY_INPUT_LIMITS.storeNameMax,
          messages.storeNameMax,
        ),
      trackingNumber: withoutHtml().max(
        DELIVERY_INPUT_LIMITS.trackingNumberMax,
        messages.trackingNumberMax,
      ),
      trackingUrl: z
        .string()
        .refine(
          (value) => value.trim().length <= DELIVERY_INPUT_LIMITS.trackingUrlMax,
          messages.trackingUrlMax,
        )
        .refine(
          (value) =>
            value.trim() === "" ||
            value.trim().length > DELIVERY_INPUT_LIMITS.trackingUrlMax ||
            UpdateDeliveryInputSchema.shape.trackingUrl.safeParse(value).success,
          messages.trackingUrl,
        ),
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
      if (values.isFree || values.price.trim() !== "") return;
      if (isLeftBlank("price") && saved?.isFree === false) return;
      context.addIssue({ code: "custom", message: messages.priceRequired, path: ["price"] });
    });
}

export function deliveryFormDefaults({
  delivery,
  today,
}: {
  delivery: Nullable<DeliveryView>;
  today: string;
}): DeliveryFormValues {
  return {
    currency: delivery?.currency ?? DEFAULT_CURRENCY,
    deliveryService: delivery?.deliveryService ?? "",
    expectedDeliveryDate: delivery?.expectedDeliveryDate ?? "",
    isFree: delivery?.isFree ?? false,
    note: delivery?.note ?? "",
    orderDate: delivery === null ? today : (delivery.orderDate ?? ""),
    orderNumber: delivery?.orderNumber ?? "",
    price: delivery?.price == null ? "" : String(delivery.price),
    storeName: delivery?.storeName ?? "",
    trackingNumber: delivery?.trackingNumber ?? "",
    trackingUrl: delivery?.trackingUrl ?? "",
  };
}

export function deliveryFormPatch({
  baseline,
  current,
}: {
  baseline: DeliveryFormValues;
  current: DeliveryFormValues;
}): Nullable<UpdateDeliveryInput> {
  const patch: UpdateDeliveryInput = {};
  for (const field of DELIVERY_TEXT_FIELDS) {
    const next = canonicalText({ field, value: current[field] });
    if (next !== canonicalText({ field, value: baseline[field] })) patch[field] = next;
  }

  const price = canonicalPrice(current);
  if (current.isFree !== baseline.isFree) patch.isFree = current.isFree;
  if (current.isFree) {
    if (!baseline.isFree) patch.price = null;
  } else if (
    price !== canonicalPrice(baseline) ||
    (price !== null && current.currency !== baseline.currency)
  ) {
    patch.price = price;
    if (price !== null) patch.currency = current.currency;
  }

  return Object.keys(patch).length === 0 ? null : patch;
}

export function isDeliveryFormField(field: string): field is keyof DeliveryFormValues {
  return (
    field === "currency" ||
    field === "isFree" ||
    field === "price" ||
    DELIVERY_TEXT_FIELDS.some((name) => name === field)
  );
}

export function isDeliverySaved({
  delivery,
  payload,
}: {
  delivery: Nullable<DeliveryView>;
  payload: CreateDeliveryInput | UpdateDeliveryInput;
}): boolean {
  if (delivery === null) return false;
  return Object.entries(payload).every(
    ([field, value]) =>
      value === undefined ||
      (field === "currency" && payload.isFree === true) ||
      Reflect.get(delivery, field) === value,
  );
}

export function toCreateDeliveryPayload(values: DeliveryFormValues): CreateDeliveryInput {
  const payload: CreateDeliveryInput = {
    currency: values.currency,
    isFree: values.isFree,
    orderDate: values.orderDate,
    storeName: canonicalText({ field: "storeName", value: values.storeName }) ?? "",
  };
  for (const field of DELIVERY_TEXT.optional) {
    const text = canonicalText({ field, value: values[field] });
    if (text !== null) payload[field] = text;
  }
  const price = canonicalPrice(values);
  if (price !== null) payload.price = price;
  return payload;
}

function canonicalPrice({ isFree, price }: DeliveryFormValues): Nullable<number> {
  return isFree || price.trim() === "" ? null : Number(price);
}

function canonicalText({
  field,
  value,
}: {
  field: DeliveryTextField;
  value: string;
}): Nullable<string> {
  const text = emptyToNull(value);
  const parsed = UpdateDeliveryInputSchema.shape[field].safeParse(text);
  return parsed.success ? (parsed.data ?? null) : text;
}
