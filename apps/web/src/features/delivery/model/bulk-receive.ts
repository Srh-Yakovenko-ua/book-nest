import type {
  Nullable,
  ReceiveShipmentsPreviewItem,
  ReceiveShipmentsResultView,
  ReceiveShipmentsSkipReason,
  ShipmentContentsReceipt,
} from "@app/shared";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkWriteOutcome } from "@/components/bulk-selection/use-bulk-operation";

import { assertNever } from "@/lib/assert-never";

import type { SelectableShipment } from "./order-card-model";

export type ReceiveConfirmation = {
  excluded: readonly BulkItemResult[];
  expectedContents: readonly ShipmentContentsReceipt[];
};

export function outcomeOfReceive(result: ReceiveShipmentsResultView): BulkWriteOutcome {
  return {
    items: [
      ...result.receivedShipmentIds.map((id): BulkItemResult => ({
        id,
        outcome: "changed",
        proof: "response",
      })),
      ...result.skipped.map(({ reason, shipmentId }) => toSkippedResult(shipmentId, reason)),
    ],
    reference: result,
  };
}

export function receiveConfirmation(
  items: readonly ReceiveShipmentsPreviewItem[],
): ReceiveConfirmation {
  return {
    excluded: settledByPreview(items, "response"),
    expectedContents: items.flatMap((item) =>
      item.status === "ready"
        ? [{ contentsDigest: item.contentsDigest, shipmentId: item.shipmentId }]
        : [],
    ),
  };
}

export function selectedBooksCount({
  selectedIds,
  shipments,
}: {
  selectedIds: Iterable<string>;
  shipments: readonly SelectableShipment[];
}): Nullable<number> {
  const countById = new Map(shipments.map(({ activeItemsCount, id }) => [id, activeItemsCount]));
  let total = 0;
  for (const id of selectedIds) {
    const count = countById.get(id);
    if (count === undefined) return null;
    total += count;
  }
  return total;
}

export function settledByPreview(
  items: readonly ReceiveShipmentsPreviewItem[],
  proof: "readback" | "response",
): BulkItemResult[] {
  return items.flatMap((item): BulkItemResult[] => {
    switch (item.status) {
      case "already_received":
        return [{ id: item.shipmentId, outcome: "already", proof }];
      case "not_active":
      case "unavailable":
        return [{ id: item.shipmentId, outcome: "unavailable", proof }];
      case "ready":
        return [];
      default:
        return assertNever(item);
    }
  });
}

function toSkippedResult(id: string, reason: ReceiveShipmentsSkipReason): BulkItemResult {
  switch (reason) {
    case "already_received":
      return { id, outcome: "already", proof: "response" };
    case "contents_changed":
      return { id, outcome: "skipped", proof: "response", reason };
    case "not_active":
    case "not_found":
      return { id, outcome: "unavailable", proof: "response" };
    default:
      return assertNever(reason);
  }
}
