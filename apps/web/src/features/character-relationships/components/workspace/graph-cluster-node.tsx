"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { useNetworkBucketLabel } from "./use-network-bucket-label";
import { useRevealOnFocus } from "./use-reveal-on-focus";

const CLUSTER_NODE_STYLES = {
  badge:
    "grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary zoom-overview:hidden",
  card: "flex h-24 w-52 cursor-pointer items-center gap-3 rounded-2xl border px-3 text-left text-foreground shadow-sm transition outline-none hover:border-primary/60 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
  count: "text-xs font-medium text-muted-foreground zoom-overview:hidden zoom-exploration:text-sm",
  dimmed: {
    neighbor: "border-border/60 bg-card/70 text-muted-foreground shadow-none",
    overview: "border-border/60 bg-card/70 text-muted-foreground shadow-none",
  },
  emphasized: "border-primary/60 ring-2 ring-primary/20",
  handle: "opacity-0",
  name: "text-sm leading-tight font-semibold zoom-overview:text-lg zoom-exploration:text-base",
  role: {
    neighbor: "border-dashed border-border bg-card/90",
    overview: "border-border bg-card",
  },
  selected:
    "scale-105 border-2 border-primary bg-accent shadow-md ring-4 ring-primary/20 hover:border-primary",
  selectedMeta: "text-accent-foreground",
  selectedName: "text-ink",
  summary: "hidden text-xs text-muted-foreground zoom-details:block",
} as const;

export function GraphClusterNode({ id }: NodeProps<GraphSceneFlowNode>) {
  const t = useTranslations("relationships.workspace.network.cluster");
  const { clusters, onClusterOpen, selection } = useGraphScene();
  const { emphasis } = useGraphNetworkScene();
  const toLabel = useNetworkBucketLabel();
  const revealOnFocus = useRevealOnFocus(id);
  const cluster = clusters.get(id);
  if (cluster === undefined) return null;

  const name = toLabel(cluster.bucket.label);
  const count = cluster.bucket.memberIds.length;
  const { internalPairCount, linkedBucketCount } = cluster.summary;
  const focusPairs = cluster.focusPairCount ?? 0;
  const isSelected = selection?.kind === "group" && selection.id === id;
  const isEmphasized = emphasis?.characterIds.has(id) ?? false;
  const isDimmed = emphasis !== null && !isEmphasized && !isSelected;
  const label =
    cluster.role === "neighbor"
      ? t("openNeighbor", { count, name, pairs: focusPairs })
      : t("open", { count, linked: linkedBucketCount, name, pairs: internalPairCount });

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
        aria-label={label}
        className={cn(
          CLUSTER_NODE_STYLES.card,
          CLUSTER_NODE_STYLES.role[cluster.role],
          isEmphasized && CLUSTER_NODE_STYLES.emphasized,
          isDimmed && CLUSTER_NODE_STYLES.dimmed[cluster.role],
          isSelected && CLUSTER_NODE_STYLES.selected,
        )}
        onClick={() => onClusterOpen(id)}
        onFocus={revealOnFocus}
        type="button"
      >
        <span aria-hidden className={CLUSTER_NODE_STYLES.badge}>
          <UiIcon name="users-round" size={18} />
        </span>
        <span aria-hidden className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(CLUSTER_NODE_STYLES.name, isSelected && CLUSTER_NODE_STYLES.selectedName)}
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
          <span
            className={cn(
              CLUSTER_NODE_STYLES.summary,
              isSelected && CLUSTER_NODE_STYLES.selectedMeta,
            )}
          >
            {cluster.role === "neighbor"
              ? t("withFocus", { count: focusPairs })
              : t("summary", { linked: linkedBucketCount, pairs: internalPairCount })}
          </span>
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
