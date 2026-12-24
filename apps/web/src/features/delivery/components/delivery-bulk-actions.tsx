"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { SelectionCandidates } from "@/components/bulk-selection/selection-scope";

import { BulkActionBar, SelectionAnnouncement } from "@/components/bulk-selection/bulk-action-bar";
import { useSelection, useSelectionContext } from "@/components/bulk-selection/selection-context";
import { captureCandidates } from "@/components/bulk-selection/selection-scope";
import { useBulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import type { SelectableShipment } from "../model/order-card-model";

import { useBulkReceive } from "../hooks/use-bulk-receive";
import { selectedBooksCount } from "../model/bulk-receive";
import { DeliveryBulkReceiveDialog } from "./delivery-bulk-receive-dialog";
import { DeliveryOperationResult, DeliverySelectionReview } from "./delivery-selection-items";

type DeliveryBulkDialog = { candidates: SelectionCandidates; kind: "receive" } | { kind: "review" };

export function DeliveryBulkActions({ shipments }: { shipments: readonly SelectableShipment[] }) {
  const t = useTranslations("delivery.bulk");
  const tMode = useTranslations("common.bulkSelection.mode");
  const { store, unit } = useSelectionContext();
  const selected = useSelection((state) => state.selected);
  const operation = useBulkOperation(store);
  const [dialog, setDialog] = useState<Nullable<DeliveryBulkDialog>>(null);
  const receive = useBulkReceive({
    onRetry: (ids) =>
      setDialog({ candidates: { allIds: ids, loadedIds: ids, unit }, kind: "receive" }),
    operation,
    shipments,
  });
  const bookCount = selectedBooksCount({ selectedIds: selected.keys(), shipments });

  return (
    <>
      <SelectionAnnouncement />
      {selected.size > 0 ? (
        <BulkActionBar
          actions={[
            {
              icon: "check-circle",
              id: "receive",
              inlineFrom: "compact",
              label: t("receive"),
              onSelect: () =>
                setDialog({
                  candidates: captureCandidates(store.getState(), unit),
                  kind: "receive",
                }),
              tone: "primary",
            },
          ]}
          details={
            <span className="text-sm text-muted-foreground tabular-nums">
              {bookCount === null
                ? tMode("bookCountUnknown")
                : tMode("booksInShipments", { count: bookCount })}
            </span>
          }
          isPending={operation.isPending}
          onReview={() => setDialog({ kind: "review" })}
        />
      ) : null}
      {dialog?.kind === "receive" ? (
        <DeliveryBulkReceiveDialog
          candidates={dialog.candidates}
          onClose={() => setDialog(null)}
          onConfirm={receive}
        />
      ) : null}
      {dialog?.kind === "review" ? (
        <DeliverySelectionReview onClose={() => setDialog(null)} shipments={shipments} />
      ) : null}
      <DeliveryOperationResult operation={operation} shipments={shipments} />
    </>
  );
}
