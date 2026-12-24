import type { ShipmentStatus } from "@app/shared";

import { createHash } from "node:crypto";

const DIGEST_ALGORITHM = "sha256";

type ShipmentContents = {
  items: readonly ShipmentContentsItem[];
  shipmentId: string;
  status: ShipmentStatus;
};

type ShipmentContentsItem = {
  bookId: string;
  id: string;
};

export function digestShipmentContents({ items, shipmentId, status }: ShipmentContents): string {
  const contents = items
    .map((item) => `${item.id}:${item.bookId}`)
    .sort()
    .join(",");
  const canonical = `shipment=${shipmentId}&status=${status}&items=${contents}`;
  return createHash(DIGEST_ALGORITHM).update(canonical).digest("base64url");
}
