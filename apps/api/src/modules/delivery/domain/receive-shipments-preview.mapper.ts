import type {
  Nullable,
  ReceiveShipmentsPreview,
  ReceiveShipmentsPreviewItem,
  ShipmentStatus,
} from "@app/shared";

import { digestShipmentContents } from "./shipment-contents-digest.js";
import { rejectTerminalShipment, toSettledShipmentReason } from "./shipment-transition.js";

type PreviewShipment = {
  id: string;
  label: Nullable<string>;
  status: ShipmentStatus;
};

type PreviewShipmentItem = {
  bookId: string;
  id: string;
  shipmentId: Nullable<string>;
};

export function toReceiveShipmentsPreview({
  items,
  requestedShipmentIds,
  shipments,
}: {
  items: readonly PreviewShipmentItem[];
  requestedShipmentIds: readonly string[];
  shipments: readonly PreviewShipment[];
}): ReceiveShipmentsPreview {
  const shipmentById = new Map(shipments.map((shipment) => [shipment.id, shipment]));
  const readyShipmentIds = new Set(
    shipments
      .filter((shipment) => rejectTerminalShipment(shipment.status) === null)
      .map((shipment) => shipment.id),
  );
  const readyItems = items.filter(
    (item) => item.shipmentId !== null && readyShipmentIds.has(item.shipmentId),
  );

  return {
    activeBookCount: countBooks(readyItems),
    eligibleShipmentCount: readyShipmentIds.size,
    items: requestedShipmentIds.map((shipmentId) =>
      toPreviewItem({
        items: readyItems,
        shipment: shipmentById.get(shipmentId.toLowerCase()),
        shipmentId,
      }),
    ),
  };
}

function countBooks(items: readonly PreviewShipmentItem[]): number {
  return new Set(items.map((item) => item.bookId)).size;
}

function toPreviewItem({
  items,
  shipment,
  shipmentId,
}: {
  items: readonly PreviewShipmentItem[];
  shipment: PreviewShipment | undefined;
  shipmentId: string;
}): ReceiveShipmentsPreviewItem {
  if (shipment === undefined) {
    return { shipmentId, status: "unavailable" };
  }

  const { id, label, status } = shipment;
  if (rejectTerminalShipment(status) !== null) {
    return { label, shipmentId, status: toSettledShipmentReason(status) };
  }

  const contents = items.filter((item) => item.shipmentId === id);
  return {
    activeBookCount: contents.length,
    contentsDigest: digestShipmentContents({ items: contents, shipmentId: id, status }),
    label,
    shipmentId,
    status: "ready",
  };
}
