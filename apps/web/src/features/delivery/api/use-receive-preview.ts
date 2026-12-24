import type { Nullable, ReceiveShipmentsPreview } from "@app/shared";

import { ReceiveShipmentsPreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { canonicalIdSet } from "@/lib/query-keys";
import { shipmentsControllerPreviewReceiveShipments } from "@/shared/api/generated/endpoints/shipments/shipments";

import { deliveryKeys } from "./delivery-keys";

export type ReceivePreviewQuery = ReturnType<typeof useReceivePreview>;

export async function previewReceiveShipments(
  shipmentIds: readonly string[],
  options?: { signal: AbortSignal },
): Promise<ReceiveShipmentsPreview> {
  return ReceiveShipmentsPreviewSchema.parse(
    await shipmentsControllerPreviewReceiveShipments(
      { shipmentIds: canonicalIdSet(shipmentIds) },
      options,
    ),
  );
}

export function useReceivePreview({
  isPaused = false,
  shipmentIds,
}: {
  isPaused?: boolean;
  shipmentIds: Nullable<readonly string[]>;
}) {
  const targetIds = canonicalIdSet(shipmentIds ?? []);

  return useQuery({
    enabled: !isPaused && targetIds.length > 0,
    gcTime: 0,
    queryFn: ({ signal }) => previewReceiveShipments(targetIds, { signal }),
    queryKey: deliveryKeys.shipments.receivePreview(targetIds),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
