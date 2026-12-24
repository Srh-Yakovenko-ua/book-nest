"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import { BulkOperationResultDialog } from "@/components/bulk-selection/bulk-operation-result";
import { namedIds } from "@/components/bulk-selection/operation-model";
import { useSelectionContext } from "@/components/bulk-selection/selection-context";
import { SelectionReviewDialog } from "@/components/bulk-selection/selection-review-dialog";
import { usePruneUnavailable } from "@/components/bulk-selection/use-prune-unavailable";

import type { SelectableShipment } from "../model/order-card-model";

import { useShipmentItems } from "../hooks/use-shipment-items";

type DeliveryOperationResultProps = {
  operation: BulkOperation;
  shipments: readonly SelectableShipment[];
};

export function DeliveryOperationResult(props: DeliveryOperationResultProps) {
  const { isReviewOpen, state } = props.operation;
  if (state === null || !isReviewOpen) return null;
  return <OpenDeliveryOperationResult {...props} items={state.items} />;
}

export function DeliverySelectionReview({
  onClose,
  shipments,
}: {
  onClose: () => void;
  shipments: readonly SelectableShipment[];
}) {
  const { store } = useSelectionContext();
  const [openedIds] = useState(() => [...store.getState().selected.keys()]);
  const { itemOf, preview } = useShipmentItems({ shipmentIds: openedIds, shipments });
  usePruneUnavailable(
    (preview.data?.items ?? []).flatMap(({ shipmentId, status }) =>
      status === "unavailable" ? [shipmentId] : [],
    ),
  );

  return (
    <SelectionReviewDialog
      itemOf={itemOf}
      onClose={onClose}
      onLoadMore={preview.isError && !preview.isFetching ? () => void preview.refetch() : undefined}
    />
  );
}

function OpenDeliveryOperationResult({
  items,
  operation,
  shipments,
}: DeliveryOperationResultProps & { items: readonly BulkItemResult[] }) {
  const t = useTranslations("delivery.bulk");
  const tResult = useTranslations("common.bulkSelection.result");
  const { itemOf } = useShipmentItems({
    shipmentIds: namedIds(items),
    shipments,
  });

  function reasonOf({ outcome, reason }: BulkItemResult): string | undefined {
    if (reason === "contents_changed") return t("contentsChanged");
    return outcome === "skipped" ? tResult("actionUnavailable") : undefined;
  }

  return <BulkOperationResultDialog itemOf={itemOf} operation={operation} reasonOf={reasonOf} />;
}
