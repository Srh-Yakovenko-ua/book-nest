"use client";

import { useNodes, useStore, ViewportPortal } from "@xyflow/react";
import { UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { toNetworkMemberZone } from "../../model/workspace/graph-network-layout";
import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

const NETWORK_FOCUS_ZONE = {
  layer: "pointer-events-none absolute -z-10",
  outline: "absolute inset-0 size-full overflow-visible",
  radius: 32,
  rect: {
    group: "fill-accent/20 stroke-accent-border",
    ungrouped: "fill-muted/40 stroke-border",
  },
  strokeWidth: 1.5,
  title: {
    badge: {
      base: "grid size-8 shrink-0 place-items-center rounded-full zoom-overview:size-9",
      group: "bg-accent text-primary",
      ungrouped: "bg-muted text-muted-foreground",
    },
    base: "@container absolute flex items-center gap-2",
    count:
      "hidden shrink-0 text-sm whitespace-nowrap text-muted-foreground @xs:inline zoom-overview:hidden",
    icon: "size-4 zoom-overview:size-5",
    inset: { x: 24, y: 16 },
    name: {
      base: "min-w-0 truncate font-heading text-xl leading-tight font-semibold zoom-overview:text-3xl zoom-details:text-lg",
      group: "text-ink",
      ungrouped: "text-foreground",
    },
  },
} as const;

type GraphNetworkFocusZoneOutlineProps = {
  height: number;
  tone: keyof typeof NETWORK_FOCUS_ZONE.rect;
  width: number;
};

export function GraphNetworkFocusZone() {
  const t = useTranslations("relationships.workspace.network.cluster");
  const toLabel = useNetworkBucketLabel();
  const { characters } = useGraphScene();
  const { focusZone } = useGraphNetworkScene();
  const nodes = useNodes<GraphSceneFlowNode>();
  const zone = toNetworkMemberZone(
    nodes.flatMap((node) => (characters.has(node.id) ? [node.position] : [])),
  );
  if (zone === null) return null;

  const tone = focusZone?.label.kind ?? "group";
  const { inset } = NETWORK_FOCUS_ZONE.title;
  const width = zone.maxX - zone.minX;
  const height = zone.maxY - zone.minY;

  return (
    <ViewportPortal>
      <div
        aria-hidden
        className={NETWORK_FOCUS_ZONE.layer}
        style={{ height, left: zone.minX, top: zone.minY, width }}
      >
        <svg className={NETWORK_FOCUS_ZONE.outline}>
          <GraphNetworkFocusZoneOutline height={height} tone={tone} width={width} />
        </svg>
        {focusZone === null ? null : (
          <div
            className={NETWORK_FOCUS_ZONE.title.base}
            style={{ left: inset.x, top: inset.y, width: width - 2 * inset.x }}
          >
            <span
              className={cn(
                NETWORK_FOCUS_ZONE.title.badge.base,
                NETWORK_FOCUS_ZONE.title.badge[tone],
              )}
            >
              <UsersRound className={NETWORK_FOCUS_ZONE.title.icon} />
            </span>
            <span
              className={cn(
                NETWORK_FOCUS_ZONE.title.name.base,
                NETWORK_FOCUS_ZONE.title.name[tone],
              )}
            >
              {toLabel(focusZone.label)}
            </span>
            <span className={NETWORK_FOCUS_ZONE.title.count}>
              {t("members", { count: focusZone.memberCount })}
            </span>
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}

function GraphNetworkFocusZoneOutline({ height, tone, width }: GraphNetworkFocusZoneOutlineProps) {
  const zoom = useStore((state) => state.transform[2]);

  return (
    <rect
      className={NETWORK_FOCUS_ZONE.rect[tone]}
      height={height}
      rx={NETWORK_FOCUS_ZONE.radius}
      strokeWidth={NETWORK_FOCUS_ZONE.strokeWidth / zoom}
      width={width}
    />
  );
}
