"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { isHoverPointer } from "./is-hover-pointer";
import { useGraphNodeDescriptionId } from "./use-graph-node-description-id";
import { useNetworkBucketLabel } from "./use-network-bucket-label";
import { useRevealOnFocus } from "./use-reveal-on-focus";

const CLUSTER_NODE_STYLES = {
  badge: {
    base: "grid size-9 shrink-0 place-items-center rounded-full zoom-overview:hidden",
    group: "bg-accent text-primary",
    ungrouped: "bg-muted text-muted-foreground",
  },
  card: "flex h-24 w-52 cursor-pointer items-center gap-3 rounded-2xl border px-3 text-left text-foreground shadow-sm transition outline-none hover:border-primary/60 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
  count: "text-xs font-medium text-muted-foreground zoom-overview:hidden zoom-exploration:text-sm",
  dimmed:
    "border-border/60 bg-card/70 text-muted-foreground shadow-none hover:bg-card hover:text-foreground",
  emphasized: "border-primary/60 ring-2 ring-primary/20",
  handle: "opacity-0",
  linkedPairs: {
    base: "text-xs text-muted-foreground zoom-overview:text-base",
    figure: {
      group: "text-base font-bold text-primary tabular-nums zoom-overview:text-2xl",
      ungrouped: "text-base font-bold text-foreground tabular-nums zoom-overview:text-2xl",
    },
  },
  name: "text-sm leading-tight font-semibold zoom-overview:text-lg zoom-exploration:text-base",
  neighborName: "zoom-exploration:text-sm",
  role: {
    neighbor: "border-dashed border-muted-foreground bg-card/90",
    overview: "border-border bg-card",
  },
  selected:
    "border-2 border-primary bg-accent shadow-md ring-4 ring-primary/20 hover:border-primary",
  selectedMeta: "text-accent-foreground",
  selectedName: "text-ink",
} as const;

export function GraphClusterNode({ id }: NodeProps<GraphSceneFlowNode>) {
  const { clusters, onClusterOpen, selection } = useGraphScene();
  const { emphasis, onHoverChange } = useGraphNetworkScene();
  const toLabel = useNetworkBucketLabel();
  const revealOnFocus = useRevealOnFocus(id);
  const descriptionId = useGraphNodeDescriptionId();
  const t = useTranslations("relationships.workspace.network.cluster");
  const cluster = clusters.get(id);
  if (cluster === undefined) return null;

  const name = toLabel(cluster.bucket.label);
  const count = cluster.bucket.memberIds.length;
  const pairs = cluster.focusPairCount ?? 0;
  const isUngrouped = cluster.bucket.label.kind === "ungrouped";
  const label =
    cluster.role === "neighbor"
      ? t(isUngrouped ? "openUngroupedNeighbor" : "openNeighbor", { count, name, pairs })
      : t(isUngrouped ? "openUngrouped" : "open", {
          count,
          linked: cluster.summary.linkedGroupCount,
          name,
        });
  const isSelected = selection?.kind === "group" && selection.id === id;
  const isEmphasized = emphasis?.characterIds.has(id) ?? false;
  const isDimmed = emphasis !== null && !isEmphasized && !isSelected;

  return (
    <div className="relative">
      <Handle
        className={CLUSTER_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Top}
        type="target"
      />
      <button
        aria-current={isSelected ? "true" : undefined}
        aria-describedby={descriptionId}
        aria-label={label}
        className={cn(
          CLUSTER_NODE_STYLES.card,
          CLUSTER_NODE_STYLES.role[cluster.role],
          isEmphasized && CLUSTER_NODE_STYLES.emphasized,
          isDimmed && CLUSTER_NODE_STYLES.dimmed,
          isSelected && CLUSTER_NODE_STYLES.selected,
        )}
        onClick={() => onClusterOpen(id)}
        onFocus={revealOnFocus}
        onPointerEnter={(event) => {
          if (isHoverPointer(event)) onHoverChange({ id, kind: "group" });
        }}
        onPointerLeave={() => onHoverChange(null)}
        type="button"
      >
        <span
          aria-hidden
          className={cn(
            CLUSTER_NODE_STYLES.badge.base,
            CLUSTER_NODE_STYLES.badge[cluster.bucket.label.kind],
          )}
        >
          <UsersRound className="size-5" />
        </span>
        <span aria-hidden className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              CLUSTER_NODE_STYLES.name,
              cluster.role === "neighbor" && CLUSTER_NODE_STYLES.neighborName,
              isSelected && CLUSTER_NODE_STYLES.selectedName,
            )}
          >
            <TruncatedText lines={2} text={name} />
          </span>
          <span
            className={cn(
              CLUSTER_NODE_STYLES.count,
              isSelected && CLUSTER_NODE_STYLES.selectedMeta,
            )}
          >
            {t("members", { count })}
          </span>
          {cluster.role === "neighbor" ? (
            <span
              className={cn(
                CLUSTER_NODE_STYLES.linkedPairs.base,
                isSelected && CLUSTER_NODE_STYLES.selectedMeta,
              )}
            >
              {t.rich("linkedPairs", {
                count: pairs,
                value: (figure) => (
                  <span
                    className={cn(
                      CLUSTER_NODE_STYLES.linkedPairs.figure[cluster.bucket.label.kind],
                      isSelected && CLUSTER_NODE_STYLES.selectedName,
                    )}
                  >
                    {figure}
                  </span>
                ),
              })}
            </span>
          ) : null}
        </span>
      </button>
      <Handle
        className={CLUSTER_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Bottom}
        type="source"
      />
    </div>
  );
}
