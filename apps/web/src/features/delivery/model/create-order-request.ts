import { parseAsStringLiteral } from "nuqs/server";

const CREATE_ORDER_REQUESTED = "1";

export const DELIVERY_CREATE_ORDER = {
  parser: parseAsStringLiteral([CREATE_ORDER_REQUESTED]).withOptions({ history: "replace" }),
  path: "/delivery/in-transit",
  urlKey: "createOrder",
  value: CREATE_ORDER_REQUESTED,
} as const;

export function deliveryCreateOrderHref(): string {
  const search = new URLSearchParams({
    [DELIVERY_CREATE_ORDER.urlKey]: DELIVERY_CREATE_ORDER.value,
  });
  return `${DELIVERY_CREATE_ORDER.path}?${search.toString()}`;
}
