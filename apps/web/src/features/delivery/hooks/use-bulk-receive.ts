"use client";

import { useTranslations } from "next-intl";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import type { ReceiveConfirmation } from "../model/bulk-receive";
import type { SelectableShipment } from "../model/order-card-model";

import { useDeliverySync } from "../api/delivery-cache";
import { useReceiveShipments } from "../api/use-order-shipment-actions";
import { previewReceiveShipments } from "../api/use-receive-preview";
import { outcomeOfReceive, settledByPreview } from "../model/bulk-receive";

export function useBulkReceive({
  onRetry,
  operation,
  shipments,
}: {
  onRetry: (shipmentIds: readonly string[]) => void;
  operation: BulkOperation;
  shipments: readonly SelectableShipment[];
}) {
  const t = useTranslations("delivery.bulk");
  const receiveShipments = useReceiveShipments();
  const sync = useDeliverySync();

  async function readBack(shipmentIds: readonly string[]): Promise<readonly BulkItemResult[]> {
    const { items } = await previewReceiveShipments(shipmentIds);
    const settled = settledByPreview(items, "readback");
    if (settled.length > 0) sync();
    return settled;
  }

  return async (
    shipmentIds: readonly string[],
    { excluded, expectedContents }: ReceiveConfirmation,
  ): Promise<boolean> => {
    const run = await operation.run({
      excluded,
      hasForm: true,
      ids: shipmentIds,
      readBack,
      retry: onRetry,
      success: (count) => t("received", { count }),
      title: t("receive"),
      write: async (readyIds) =>
        outcomeOfReceive(
          await receiveShipments.mutateAsync({
            expectedContents: expectedContents.filter(({ shipmentId }) =>
              readyIds.includes(shipmentId),
            ),
            relatedIds: shipments.flatMap(({ id, relatedIds }) =>
              readyIds.includes(id) ? relatedIds : [],
            ),
            shipmentIds: readyIds,
          }),
        ),
    });
    return run !== null && !run.isRejected;
  };
}
