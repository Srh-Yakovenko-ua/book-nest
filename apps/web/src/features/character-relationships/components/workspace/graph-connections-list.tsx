"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { GraphConnection } from "../../model/workspace/graph-connections";
import type { NetworkAggregateLink } from "../../model/workspace/graph-network-index";
import type {
  GraphPresentationCharacter,
  GraphPresentationCluster,
} from "../../model/workspace/graph-workspace-presentation";

import { useNetworkBucketLabel } from "./use-network-bucket-label";

const CONNECTIONS_LIST = {
  item: "h-auto w-full justify-start py-2 text-left whitespace-normal",
  rows: "-mx-2 grid max-h-96 gap-1 overflow-y-auto px-2 py-1",
} as const;

export type GraphNetworkConnectionsList = {
  aggregates: readonly NetworkAggregateLink[];
  characters: ReadonlyMap<string, GraphPresentationCharacter>;
  clusters: ReadonlyMap<string, GraphPresentationCluster>;
  connections: readonly GraphConnection[];
  onAggregateOpen: (aggregateId: string) => void;
  onConnectionOpen: (connectionId: string) => void;
};

type ConnectionsListPick = { id: string; kind: "aggregate" | "connection" };

type GraphConnectionsListDialogProps = {
  fallbackFocusId: string;
  list: GraphNetworkConnectionsList;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocus: RefObject<Nullable<HTMLElement>>;
};

export function GraphConnectionsListDialog({
  fallbackFocusId,
  list,
  onOpenChange,
  open,
  returnFocus,
}: GraphConnectionsListDialogProps) {
  const t = useTranslations("relationships.workspace");
  const toBucketLabel = useNetworkBucketLabel();
  const picked = useRef<Nullable<ConnectionsListPick>>(null);
  const total = list.connections.length + list.aggregates.length;

  const nameOf = (id: string): string => {
    const cluster = list.clusters.get(id);
    if (cluster !== undefined) return toBucketLabel(cluster.bucket.label);
    return list.characters.get(id)?.node.displayName ?? "";
  };

  function pick(next: ConnectionsListPick) {
    picked.current = next;
    onOpenChange(false);
  }

  function settlePick() {
    const settled = picked.current;
    picked.current = null;
    if (settled === null) return;
    if (settled.kind === "aggregate") {
      list.onAggregateOpen(settled.id);
      return;
    }
    list.onConnectionOpen(settled.id);
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        closeLabel={t("list.close")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = returnFocus.current;
          const target = trigger?.isConnected ? trigger : document.getElementById(fallbackFocusId);
          target?.focus({ preventScroll: true });
          settlePick();
        }}
        onOpenAutoFocus={() => undefined}
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg">{t("list.title", { count: total })}</DialogTitle>
          <DialogDescription>{t("list.description")}</DialogDescription>
        </DialogHeader>
        <ul className={CONNECTIONS_LIST.rows}>
          {list.aggregates.map((aggregate) => (
            <li key={aggregate.id}>
              <Button
                className={CONNECTIONS_LIST.item}
                onClick={() => pick({ id: aggregate.id, kind: "aggregate" })}
                size="card"
                type="button"
                variant="outline"
              >
                <span className="min-w-0 break-words">
                  {t("network.list.aggregate", {
                    pairs: aggregate.pairCount,
                    relations: aggregate.edgeCount,
                    source: nameOf(aggregate.sourceId),
                    target: nameOf(aggregate.targetId),
                  })}
                </span>
              </Button>
            </li>
          ))}
          {list.connections.map((connection) => (
            <li key={connection.id}>
              <Button
                className={CONNECTIONS_LIST.item}
                onClick={() => pick({ id: connection.id, kind: "connection" })}
                size="card"
                type="button"
                variant="outline"
              >
                <span className="min-w-0 break-words">
                  {t("network.list.pair", {
                    relations: connection.edgeIds.length,
                    source: nameOf(connection.sourceId),
                    target: nameOf(connection.targetId),
                  })}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
