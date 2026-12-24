"use client";

import type { ReactNode } from "react";

import { SHIPMENT_BULK_LIMITS } from "@app/shared";

import { SelectionProvider, usePublishLoaded } from "@/components/bulk-selection/selection-context";
import { SelectionModeToggle } from "@/components/bulk-selection/selection-controls";

export function DeliverySelectionHarness({
  children,
  shipmentIds,
}: {
  children: ReactNode;
  shipmentIds: readonly string[];
}) {
  return (
    <SelectionProvider cap={SHIPMENT_BULK_LIMITS.shipmentIdsMax} unit="shipments">
      <PublishedShipments shipmentIds={shipmentIds} />
      <SelectionModeToggle />
      {children}
    </SelectionProvider>
  );
}

function PublishedShipments({ shipmentIds }: { shipmentIds: readonly string[] }) {
  usePublishLoaded({ isTransitioning: false, items: shipmentIds.map((id) => ({ id })) });
  return null;
}
