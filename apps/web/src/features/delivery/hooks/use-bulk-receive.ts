"use client";

import { useTranslations } from "next-intl";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import type { ReceiveConfirmation } from "../model/bulk-receive";

import { useDeliverySync } from "../api/delivery-cache";
import { useReceiveShipments } from "../api/use-order-shipment-actions";
import { previewReceiveShipments } from "../api/use-receive-preview";
import { outcomeOfReceive, settledByPreview } from "../model/bulk-receive";

export function useBulkReceive({
  onRetry,
  operation,
}: {
  onRetry: (shipmentIds: readonly string[]) => void;
  operation: BulkOperation;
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
      ids: shipmentIds,
      readBack,
      retry: onRetry,
      success: (count) => t("received", { count }),
      title: t("receive"),
      write: async (readyIds) =>
        outcomeOfReceive(
          await receiveShipments.mutateAsync(
            expectedContents.filter(({ shipmentId }) => readyIds.includes(shipmentId)),
          ),
        ),
    });
    return run !== null && !run.isRejected;
  };
}
