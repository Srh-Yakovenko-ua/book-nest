"use client";

import { useTranslations } from "next-intl";

import type { ShipmentPosition } from "../model/order-card-model";

export function useShipmentTitle() {
  const t = useTranslations("delivery.card");

  return ({ count, index }: ShipmentPosition): string =>
    count === 1 ? t("shipment") : t("shipmentNumber", { number: index + 1 });
}
