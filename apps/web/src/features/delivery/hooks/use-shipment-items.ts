"use client";

import { useTranslations } from "next-intl";

import type { SelectionItemView } from "@/components/bulk-selection/selection-item";

import { assertNever } from "@/lib/assert-never";

import type { SelectableShipment } from "../model/order-card-model";

import { useReceivePreview } from "../api/use-receive-preview";

export function useShipmentItems({
  shipmentIds,
  shipments,
}: {
  shipmentIds: readonly string[];
  shipments: readonly SelectableShipment[];
}) {
  const t = useTranslations("delivery.bulk");
  const loaded = new Map(shipments.map((shipment) => [shipment.id, shipment]));
  const preview = useReceivePreview({ shipmentIds: shipmentIds.filter((id) => !loaded.has(id)) });
  const previewed = new Map((preview.data?.items ?? []).map((item) => [item.shipmentId, item]));

  function itemOf(id: string): SelectionItemView {
    const shipment = loaded.get(id);
    if (shipment !== undefined) {
      return {
        kind: "ready",
        subtitle: t("itemBooks", { count: shipment.activeItemsCount }),
        title: shipment.label,
      };
    }
    const item = previewed.get(id);
    if (item === undefined) return { kind: preview.isFetching ? "checking" : "restricted" };
    switch (item.status) {
      case "already_received":
        return {
          kind: "ready",
          subtitle: t("itemAlreadyReceived"),
          title: item.label ?? t("unnamedShipment"),
        };
      case "not_active":
        return {
          kind: "ready",
          subtitle: t("itemNotActive"),
          title: item.label ?? t("unnamedShipment"),
        };
      case "ready":
        return {
          kind: "ready",
          subtitle: t("itemBooks", { count: item.activeBookCount }),
          title: item.label ?? t("unnamedShipment"),
        };
      case "unavailable":
        return { kind: "restricted" };
      default:
        return assertNever(item);
    }
  }

  return { itemOf, preview };
}
