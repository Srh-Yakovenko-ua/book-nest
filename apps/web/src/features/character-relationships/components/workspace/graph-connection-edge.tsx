"use client";

import type { Nullable } from "@app/shared";

import {
  EdgeLabelRenderer,
  type EdgeProps,
  type InternalNode,
  useInternalNode,
} from "@xyflow/react";

import { cn } from "@/lib/utils";

import type { RelationshipGraphRect } from "../../model/relationship-graph-geometry";
import type { NetworkEdgeState } from "../../model/workspace/graph-network-edge-stroke";
import type { GraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";

import { toRelationshipGraphEdgeGeometry } from "../../model/relationship-graph-geometry";
import {
  toNetworkAggregateKind,
  toNetworkEdgeStroke,
} from "../../model/workspace/graph-network-edge-stroke";
import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { isHoverPointer } from "./is-hover-pointer";

const CONNECTION_EDGE_STYLES = {
  arrow: {
    accent: "fill-primary dark:fill-ring",
    muted: "fill-muted-foreground group-hover/edge:fill-foreground",
    neutral: "fill-muted-foreground group-hover/edge:fill-foreground",
  },
  badge: {
    accent: "border-primary bg-accent text-accent-foreground shadow-md",
    base: "pointer-events-none absolute hidden min-w-6 items-center justify-center rounded-full border bg-card px-1.5 text-xs font-semibold tabular-nums shadow-sm",
    count: {
      always: "zoom-details:flex zoom-exploration:flex",
      details: "zoom-details:flex",
      pinned:
        "flex zoom-overview:min-w-12 zoom-overview:border-2 zoom-overview:px-3 zoom-overview:text-2xl",
    },
    muted: "border-border/60 text-muted-foreground",
    neutral: "border-border text-foreground",
  },
  group:
    "group/edge transition-opacity duration-200 hover:opacity-100 motion-reduce:transition-none",
  hit: "cursor-pointer fill-none stroke-transparent outline-none",
  hitWidth: 24,
  line: {
    accent: "fill-none stroke-primary dark:stroke-ring",
    muted: "fill-none stroke-muted-foreground group-hover/edge:stroke-foreground",
    neutral: "fill-none stroke-muted-foreground group-hover/edge:stroke-foreground",
  },
} as const;

export function GraphAggregateEdge({ id, source, target }: EdgeProps<GraphSceneFlowEdge>) {
  const { aggregates, badgeSpots, emphasis, onHoverChange, selectedEdgeIds } =
    useGraphNetworkScene();
  const geometry = useEdgeGeometry({
    isDirected: false,
    labelAt: badgeSpots.get(id),
    source,
    target,
  });
  const aggregate = aggregates.get(id);
  if (geometry === null || aggregate === undefined) return null;

  const stroke = toNetworkEdgeStroke({
    kind: toNetworkAggregateKind({ sourceId: source, targetId: target }),
    pairCount: aggregate.pairCount,
    state: toEdgeState({ emphasis, id, isSelected: selectedEdgeIds.has(id) }),
  });

  return (
    <g
      className={CONNECTION_EDGE_STYLES.group}
      onPointerEnter={(event) => {
        if (isHoverPointer(event)) onHoverChange({ id, kind: "aggregate" });
      }}
      onPointerLeave={() => onHoverChange(null)}
      opacity={stroke.opacity}
    >
      <path
        className={CONNECTION_EDGE_STYLES.line[stroke.tone]}
        d={geometry.path}
        strokeDasharray={stroke.dash ?? undefined}
        strokeLinecap="round"
        strokeWidth={stroke.width}
      />
      <path
        className={CONNECTION_EDGE_STYLES.hit}
        d={geometry.path}
        strokeWidth={CONNECTION_EDGE_STYLES.hitWidth}
      />
      {stroke.count === "hidden" ? null : (
        <EdgeLabelRenderer>
          <span
            aria-hidden
            className={cn(
              CONNECTION_EDGE_STYLES.badge.base,
              CONNECTION_EDGE_STYLES.badge.count[stroke.count],
              CONNECTION_EDGE_STYLES.badge[stroke.tone],
            )}
            style={{
              transform: `translate(-50%, -50%) translate(${geometry.label.x}px, ${geometry.label.y}px)`,
            }}
          >
            {aggregate.pairCount}
          </span>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}

export function GraphConnectionEdge({ id, source, target }: EdgeProps<GraphSceneFlowEdge>) {
  const { connections } = useGraphScene();
  const { emphasis, onHoverChange, selectedEdgeIds } = useGraphNetworkScene();
  const connection = connections.get(id);
  const isDirected = connection?.direction.kind === "directed";
  const reversed =
    connection?.direction.kind === "directed" && connection.direction.sourceId !== source;
  const geometry = useEdgeGeometry({
    isDirected,
    source: reversed ? target : source,
    target: reversed ? source : target,
  });
  if (connection === undefined || geometry === null) return null;

  const stroke = toNetworkEdgeStroke({
    kind: "pair",
    pairCount: 1,
    state: toEdgeState({ emphasis, id, isSelected: selectedEdgeIds.has(id) }),
  });

  return (
    <g
      className={CONNECTION_EDGE_STYLES.group}
      onPointerEnter={(event) => {
        if (isHoverPointer(event)) onHoverChange({ id, kind: "connection" });
      }}
      onPointerLeave={() => onHoverChange(null)}
      opacity={stroke.opacity}
    >
      <path
        className={CONNECTION_EDGE_STYLES.line[stroke.tone]}
        d={geometry.path}
        strokeDasharray={stroke.dash ?? undefined}
        strokeWidth={stroke.width}
      />
      {geometry.arrow === null ? null : (
        <polygon className={CONNECTION_EDGE_STYLES.arrow[stroke.tone]} points={geometry.arrow} />
      )}
      <path
        className={CONNECTION_EDGE_STYLES.hit}
        d={geometry.path}
        strokeWidth={CONNECTION_EDGE_STYLES.hitWidth}
      />
    </g>
  );
}

function toEdgeState({
  emphasis,
  id,
  isSelected,
}: {
  emphasis: Nullable<GraphPersonEmphasis>;
  id: string;
  isSelected: boolean;
}): NetworkEdgeState {
  if (isSelected) return "selected";
  if (emphasis === null) return "idle";
  return emphasis.connectionIds.has(id) ? "emphasized" : "dimmed";
}

function toRect(node: InternalNode<GraphSceneFlowNode>): Nullable<RelationshipGraphRect> {
  const { height, width } = node.measured;
  if (height === undefined || width === undefined) return null;
  const { x, y } = node.internals.positionAbsolute;
  return { height, width, x, y };
}

function useEdgeGeometry({
  isDirected,
  labelAt,
  source,
  target,
}: {
  isDirected: boolean;
  labelAt?: number;
  source: string;
  target: string;
}) {
  const sourceNode = useInternalNode<GraphSceneFlowNode>(source);
  const targetNode = useInternalNode<GraphSceneFlowNode>(target);
  if (sourceNode === undefined || targetNode === undefined) return null;
  const sourceRect = toRect(sourceNode);
  const targetRect = toRect(targetNode);
  if (sourceRect === null || targetRect === null) return null;
  return toRelationshipGraphEdgeGeometry({
    isDirected,
    labelAt,
    lane: 0,
    source: sourceRect,
    target: targetRect,
  });
}
