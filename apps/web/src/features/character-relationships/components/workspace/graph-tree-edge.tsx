"use client";

import type { Nullable } from "@app/shared";

import {
  EdgeLabelRenderer,
  type EdgeProps,
  type InternalNode,
  useInternalNode,
  useStore,
} from "@xyflow/react";

import { cn } from "@/lib/utils";

import type { GenealogyZoomLevel } from "../../model/workspace/graph-genealogy-camera";
import type { TreeEdgeBox, TreeEdgeGeometry } from "../../model/workspace/graph-tree-edge-geometry";
import type { GraphTreeEmphasis } from "../../model/workspace/graph-tree-emphasis";
import type { TreePairSemantics } from "../../model/workspace/graph-tree-pairs";
import type {
  GraphSceneFlowEdge,
  GraphSceneFlowNode,
  GraphSceneSelection,
  GraphSceneValue,
} from "./graph-scene-context";

import { toGenealogyZoomLevel } from "../../model/workspace/graph-genealogy-camera";
import {
  toTreeArcGeometry,
  toTreeLineageGeometry,
  toTreeStraightGeometry,
} from "../../model/workspace/graph-tree-edge-geometry";
import { useGraphScene } from "./graph-scene-context";
import { useGraphTreeScene } from "./graph-tree-scene-context";
import { GRAPH_TREE_LINEAGE_DASH, GRAPH_TREE_TONES } from "./graph-tree-tones";
import { useGraphTreeLabels } from "./use-graph-tree-labels";

const TREE_EDGE_STYLES = {
  badge:
    "pointer-events-none absolute flex items-center gap-0.5 rounded-full border px-1 py-0.5 text-xs leading-none font-semibold text-foreground shadow-soft",
  badgeEmphasized: "ring-2 ring-ring",
  badgeFrom: 0.5,
  branch: {
    coarseHit: "pointer-coarse:stroke-40",
    dimmed: "opacity-25",
    transition: "transition-opacity duration-200 ease-out motion-reduce:transition-none",
  },
  genealogy: {
    opacity: {
      lineage: {
        dimmed: "opacity-25",
        direct: "opacity-100",
        normal: "opacity-100",
        outside: "opacity-40",
      },
      other: {
        dimmed: "opacity-20",
        direct: "opacity-100",
        normal: "opacity-100",
        outside: "opacity-30",
      },
    },
    scale: {
      details: { lineage: 1.5, other: 1 },
      exploration: { lineage: 1.75, other: 1 },
      overview: { lineage: 3, other: 1.5 },
    },
    transition: "transition-opacity duration-200 ease-out motion-reduce:transition-none",
  },
  halo: "fill-none stroke-ring/30",
  haloWidth: 10,
  hit: "cursor-pointer fill-none stroke-transparent outline-none",
  hitWidth: 18,
  kindLabelFrom: 0.75,
  width: { idle: 2, selected: 3.5 },
} as const;

type BranchEdgeState = "dimmed" | "hovered" | "idle" | "pinned";

type GenealogyEdgeEmphasis = "dimmed" | "direct" | "normal" | "outside";

type GenealogyLineKind = "lineage" | "other";

type TreeEdgeLook = {
  className: string | undefined;
  dash: string | undefined;
  haloWidth: number;
  hasHalo: boolean;
  isFaded: boolean;
  width: number;
};

export function GraphTreeEdge({ id, source, target }: EdgeProps<GraphSceneFlowEdge>) {
  const { characters, selection } = useGraphScene();
  const { arcPairIds, branch, genealogy, pairs } = useGraphTreeScene();
  const labels = useGraphTreeLabels();
  const level = useStore((state) => toGenealogyZoomLevel(state.transform[2]));
  const zoomAllowsBadge = useStore((state) => state.transform[2] >= TREE_EDGE_STYLES.badgeFrom);
  const zoomAllowsKind = useStore((state) => state.transform[2] >= TREE_EDGE_STYLES.kindLabelFrom);
  const pair = pairs.get(id);
  const lineage = pair?.lineage ?? null;
  const [fromId, toId] = lineage === null ? [source, target] : [lineage.parentId, lineage.childId];
  const fromNode = useInternalNode<GraphSceneFlowNode>(fromId);
  const toNode = useInternalNode<GraphSceneFlowNode>(toId);
  if (pair === undefined) return null;
  const fromBox = toBox(fromNode);
  const toBoxValue = toBox(toNode);
  if (fromBox === null || toBoxValue === null) return null;

  const geometry = toGeometry({
    from: fromBox,
    isArc: arcPairIds.has(id),
    pair,
    to: toBoxValue,
  });
  const tone = GRAPH_TREE_TONES[pair.style];
  const Icon = tone.icon;
  const isSelected = selection?.kind === "connection" && selection.id === id;
  const dash =
    pair.style === "lineage" && pair.lineage !== null
      ? GRAPH_TREE_LINEAGE_DASH[pair.lineage.kind]
      : tone.dash;
  const branchState = toBranchState({ emphasis: branch?.emphasis ?? null, id });
  const isBranchEmphasized = branchState === "hovered" || branchState === "pinned";
  const look =
    genealogy === null
      ? toBranchLook({ dash, state: branchState })
      : toGenealogyLook({
          dash,
          emphasis: toGenealogyEmphasis({
            characters,
            ends: [fromId, toId],
            highlightIds: genealogy.highlightIds,
            selection,
          }),
          isSelected,
          kind: pair.style === "lineage" ? "lineage" : "other",
          level,
        });
  const showBadge =
    !look.isFaded && zoomAllowsBadge && (pair.style !== "lineage" || pair.relationshipCount > 1);
  const showKind =
    !look.isFaded &&
    zoomAllowsKind &&
    pair.style === "lineage" &&
    pair.lineage !== null &&
    pair.lineage.kind !== "biological";

  return (
    <g
      className={look.className}
      data-emphasis={branchState === "idle" ? undefined : branchState}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") branch?.onHoverConnection(id);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") branch?.onHoverConnection(null);
      }}
    >
      {look.hasHalo ? (
        <path className={TREE_EDGE_STYLES.halo} d={geometry.path} strokeWidth={look.haloWidth} />
      ) : null}
      <path
        className={cn("fill-none", tone.line)}
        d={geometry.path}
        strokeDasharray={look.dash}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={look.width}
      />
      <path
        className={cn(TREE_EDGE_STYLES.hit, branch !== null && TREE_EDGE_STYLES.branch.coarseHit)}
        d={geometry.path}
        strokeWidth={TREE_EDGE_STYLES.hitWidth}
      />
      {showBadge || showKind ? (
        <EdgeLabelRenderer>
          <div
            aria-hidden
            className={cn(
              TREE_EDGE_STYLES.badge,
              tone.badge,
              isBranchEmphasized && TREE_EDGE_STYLES.badgeEmphasized,
            )}
            style={{
              transform: `translate(-50%, -50%) translate(${geometry.label.x}px, ${geometry.label.y}px)`,
            }}
          >
            <Icon className={cn("size-3.5 shrink-0", tone.iconColor)} />
            {showKind && pair.lineage !== null ? (
              <span className="px-0.5 font-medium">{labels.lineageShort(pair.lineage.kind)}</span>
            ) : null}
            {pair.relationshipCount > 1 ? (
              <span className="pr-0.5 tabular-nums">{`×${pair.relationshipCount}`}</span>
            ) : null}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </g>
  );
}

function toBox(node: InternalNode<GraphSceneFlowNode> | undefined): Nullable<TreeEdgeBox> {
  if (node === undefined) return null;
  const { height, width } = node.measured;
  if (height === undefined || width === undefined) return null;
  const { x, y } = node.internals.positionAbsolute;
  return { height, width, x, y };
}

function toBranchLook({
  dash,
  state,
}: {
  dash: string | undefined;
  state: BranchEdgeState;
}): TreeEdgeLook {
  const { branch, haloWidth, width } = TREE_EDGE_STYLES;
  const isEmphasized = state === "hovered" || state === "pinned";
  const isDimmed = state === "dimmed";
  return {
    className: cn(branch.transition, isDimmed && branch.dimmed),
    dash,
    haloWidth,
    hasHalo: isEmphasized,
    isFaded: isDimmed,
    width: isEmphasized ? width.selected : width.idle,
  };
}

function toBranchState({
  emphasis,
  id,
}: {
  emphasis: Nullable<GraphTreeEmphasis>;
  id: string;
}): BranchEdgeState {
  if (emphasis === null) return "idle";
  if (emphasis.connectionId === id) return emphasis.isPinned ? "pinned" : "hovered";
  return emphasis.isPinned ? "dimmed" : "idle";
}

function toGenealogyEmphasis({
  characters,
  ends,
  highlightIds,
  selection,
}: {
  characters: GraphSceneValue["characters"];
  ends: readonly [string, string];
  highlightIds: Nullable<ReadonlySet<string>>;
  selection: GraphSceneSelection;
}): GenealogyEdgeEmphasis {
  if (selection?.kind === "character" && characters.has(selection.id)) {
    return ends.includes(selection.id) ? "direct" : "dimmed";
  }
  if (highlightIds === null) return "normal";
  return ends.every((id) => highlightIds.has(id)) ? "normal" : "outside";
}

function toGenealogyLook({
  dash,
  emphasis,
  isSelected,
  kind,
  level,
}: {
  dash: string | undefined;
  emphasis: GenealogyEdgeEmphasis;
  isSelected: boolean;
  kind: GenealogyLineKind;
  level: GenealogyZoomLevel;
}): TreeEdgeLook {
  const { genealogy, haloWidth, width } = TREE_EDGE_STYLES;
  const levelScale = genealogy.scale[level][kind];
  const isStrong = isSelected || emphasis === "direct";
  const scale = isStrong ? (levelScale * width.selected) / width.idle : levelScale;
  const opacityKey = isSelected ? "direct" : emphasis;
  return {
    className: cn(genealogy.transition, genealogy.opacity[kind][opacityKey]),
    dash: toScaledDash({ dash, scale }),
    haloWidth: haloWidth * levelScale,
    hasHalo: isSelected,
    isFaded: opacityKey === "dimmed" || opacityKey === "outside",
    width: width.idle * scale,
  };
}

function toGeometry({
  from,
  isArc,
  pair,
  to,
}: {
  from: TreeEdgeBox;
  isArc: boolean;
  pair: TreePairSemantics;
  to: TreeEdgeBox;
}): TreeEdgeGeometry {
  if (pair.lineage !== null) return toTreeLineageGeometry({ child: to, parent: from });
  if (isArc) return toTreeArcGeometry({ source: from, target: to });
  return toTreeStraightGeometry({ source: from, target: to });
}

function toScaledDash({
  dash,
  scale,
}: {
  dash: string | undefined;
  scale: number;
}): string | undefined {
  if (dash === undefined || scale === 1) return dash;
  return dash
    .split(" ")
    .map((part) => Number(part) * scale)
    .join(" ");
}
