import type { Nullable } from "@app/shared";

import { formatDate } from "@/lib/format";

export function orderDayText({
  addedOn,
  locale,
  order,
}: {
  addedOn: (date: string) => string;
  locale: string;
  order: { orderDate: Nullable<string>; placedOn?: string };
}): Nullable<string> {
  if (order.orderDate !== null) return formatDate(order.orderDate, locale);
  if (order.placedOn === undefined) return null;
  return addedOn(formatDate(order.placedOn, locale));
}
