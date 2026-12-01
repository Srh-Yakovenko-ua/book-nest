"use client";

import type { Nullable } from "@app/shared";

import {
  EdgeLabelRenderer,
  type EdgeProps,
  type InternalNode,
  useInternalNode,
  useStore,
} from "@xyflow/react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type {
  GraphPersonCircle,
  GraphPersonEdgeGeometry,
  GraphPersonEdgeInput,
} from "../../model/workspace/graph-person-edge-geometry";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphPairStroke } from "../../model/workspace/graph-person-strokes";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";

import { toGraphPersonDetailLevel } from "../../model/workspace/graph-person-camera";
import {
  PERSON_EDGE_GEOMETRY,
  toGraphPersonEdgeGeometry,
  toGraphPersonStrokeOffsets,
} from "../../model/workspace/graph-person-edge-geometry";
import { toGraphPersonEdgeIdleWeight } from "../../model/workspace/graph-person-emphasis";
import { GraphPersonRelationChip } from "./graph-person-relation-chip";
import { useGraphPersonScene } from "./graph-person-scene-context";
import { GRAPH_PERSON_TONES } from "./graph-person-tones";
import { useGraphScene } from "./graph-scene-context";
import { useGraphPairLabel } from "./use-graph-pair-label";

const PERSON_EDGE_STYLES = {
  group: "transition-opacity duration-200 motion-reduce:transition-none",
  halo: "fill-none stroke-ring/25",
  haloWidth: 10,
  hit: "cursor-pointer fill-none stroke-transparent outline-none",
  hitWidth: 24,
  labelCharWidth: 6.5,
  labelPadding: 40,
  opacity: { dimmed: 0.35, emphasized: 1, idle: 1 },
  width: { emphasized: 3, idle: { peripheral: 1.5, root: 2.5 }, selected: 3.5 },
} as const;

type GraphPersonEdgeEnd = { circle: GraphPersonCircle; id: string };

export function GraphPersonEdge({ id, source, target }: EdgeProps<GraphSceneFlowEdge>) {
  const { connections, selection } = useGraphScene();
  const { emphasis, labelPairIds, onFocusChange, rootId, semantics, strokes } =
    useGraphPersonScene();
  const toBadgeLabels = useBadgeLabels();
  const zoomAllowsLabel = useStore(
    (state) => toGraphPersonDetailLevel(state.transform[2]) === "detail",
  );
  const connection = connections.get(id);
  const pair = semantics.get(id);
  const pairStrokes = strokes.get(id);
  const sourceNode = useInternalNode<GraphSceneFlowNode>(source);
  const targetNode = useInternalNode<GraphSceneFlowNode>(target);
  if (connection === undefined || pair === undefined || pairStrokes === undefined) return null;
  const sourceCircle = toCircle(sourceNode);
  const targetCircle = toCircle(targetNode);
  if (sourceCircle === null || targetCircle === null) return null;
  const geometry = toGraphPersonEdgeGeometry({
    isDirected: false,
    offset: 0,
    source: sourceCircle,
    target: targetCircle,
  });
  if (geometry === null) return null;

  const offsets = toGraphPersonStrokeOffsets(pairStrokes.length);
  const lanes = pairStrokes.flatMap((stroke, index) => {
    const laneGeometry = toGraphPersonEdgeGeometry(
      toLaneInput({
        offset: offsets[index] ?? 0,
        source: { circle: sourceCircle, id: source },
        stroke,
        target: { circle: targetCircle, id: target },
      }),
    );
    return laneGeometry === null ? [] : [{ geometry: laneGeometry, stroke }];
  });
  const spread = (pairStrokes.length - 1) * PERSON_EDGE_GEOMETRY.strokeSpacing;
  const isSelected = selection?.kind === "connection" && selection.id === id;
  const isEmphasized = isSelected || (emphasis?.connectionIds.has(id) ?? false);
  const isDimmed = emphasis !== null && !emphasis.connectionIds.has(id) && !isSelected;
  const strokeWidth = isSelected
    ? PERSON_EDGE_STYLES.width.selected
    : isEmphasized
      ? PERSON_EDGE_STYLES.width.emphasized
      : PERSON_EDGE_STYLES.width.idle[toGraphPersonEdgeIdleWeight({ connection, rootId })];
  const opacity = isDimmed
    ? PERSON_EDGE_STYLES.opacity.dimmed
    : PERSON_EDGE_STYLES.opacity[isEmphasized ? "emphasized" : "idle"];
  const fitsEdge = (text: string) =>
    text.length * PERSON_EDGE_STYLES.labelCharWidth + PERSON_EDGE_STYLES.labelPadding <=
    geometry.freeLength;
  const label =
    zoomAllowsLabel && !isDimmed && labelPairIds.has(id)
      ? toBadgeLabels(pair).find(fitsEdge)
      : undefined;

  return (
    <g
      className={PERSON_EDGE_STYLES.group}
      onMouseEnter={() => onFocusChange({ id, kind: "connection" })}
      onMouseLeave={() => onFocusChange(null)}
      opacity={opacity}
    >
      {isSelected ? (
        <path
          className={PERSON_EDGE_STYLES.halo}
          d={geometry.path}
          strokeWidth={PERSON_EDGE_STYLES.haloWidth + spread}
        />
      ) : null}
      {lanes.map((lane) => (
        <GraphPersonEdgeLane
          geometry={lane.geometry}
          key={lane.stroke.key}
          stroke={lane.stroke}
          strokeWidth={strokeWidth}
        />
      ))}
      <path
        className={PERSON_EDGE_STYLES.hit}
        d={geometry.path}
        strokeWidth={PERSON_EDGE_STYLES.hitWidth + spread}
      />
      {label === undefined ? null : (
        <EdgeLabelRenderer>
          <div
            aria-hidden
            className="pointer-events-none absolute w-max"
            style={{
              transform: `translate(-50%, -50%) translate(${geometry.label.x}px, ${geometry.label.y}px)`,
            }}
          >
            <GraphPersonRelationChip label={label} semantics={pair} size="canvas" />
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}

function GraphPersonEdgeLane({
  geometry,
  stroke,
  strokeWidth,
}: {
  geometry: GraphPersonEdgeGeometry;
  stroke: GraphPairStroke;
  strokeWidth: number;
}) {
  const tone = GRAPH_PERSON_TONES[stroke.tone];
  return (
    <>
      <path
        className={cn("fill-none", tone.line)}
        d={geometry.path}
        strokeDasharray={tone.dash}
        strokeLinecap="round"
        strokeWidth={strokeWidth}
      />
      {geometry.arrow === null ? null : <polygon className={tone.arrow} points={geometry.arrow} />}
    </>
  );
}

function toCircle(node: InternalNode<GraphSceneFlowNode> | undefined): Nullable<GraphPersonCircle> {
  if (node === undefined) return null;
  const { height, width } = node.measured;
  if (height === undefined || width === undefined) return null;
  const { x, y } = node.internals.positionAbsolute;
  return { center: { x: x + width / 2, y: y + height / 2 }, radius: Math.min(width, height) / 2 };
}

function toLaneInput({
  offset,
  source,
  stroke,
  target,
}: {
  offset: number;
  source: GraphPersonEdgeEnd;
  stroke: GraphPairStroke;
  target: GraphPersonEdgeEnd;
}): GraphPersonEdgeInput {
  if (stroke.arrowTowardId === target.id) {
    return { isDirected: true, offset, source: source.circle, target: target.circle };
  }
  if (stroke.arrowTowardId === source.id) {
    return { isDirected: true, offset: -offset, source: target.circle, target: source.circle };
  }
  return { isDirected: false, offset, source: source.circle, target: target.circle };
}

function useBadgeLabels(): (pair: GraphPairSemantics) => string[] {
  const t = useTranslations("relationships.workspace.pair");
  const toLabel = useGraphPairLabel();

  return (pair) => {
    if (pair.tone === "masked") return [t("masked")];
    if (pair.relationshipCount === 1) return [toLabel(pair)];
    return [toLabel(pair), t("count", { count: pair.relationshipCount })];
  };
}
