"use client";

import type { Nullable } from "@app/shared";

import { useReactFlow, useStoreApi } from "@xyflow/react";

import type { RelationshipGraphPoint } from "../../model/relationship-graph-layout";
import type {
  GraphPersonArea,
  GraphPersonBox,
  GraphPersonInsets,
  GraphPersonOuterRing,
  GraphPersonPaneFrame,
  GraphPersonViewport,
} from "../../model/workspace/graph-person-camera";
import type { GraphPersonLabels } from "../../model/workspace/graph-person-labels";
import type {
  GraphSceneFlowEdge,
  GraphSceneFlowNode,
  GraphSceneSelection,
  GraphSceneValue,
} from "./graph-scene-context";

import {
  fitGraphPersonBounds,
  fitGraphPersonMap,
  keepGraphPersonScreenAnchor,
  toGraphPersonBounds,
  toGraphPersonDetailLevel,
  toGraphPersonInitialViewport,
  toGraphPersonRevealTargets,
  toGraphPersonRevealViewport,
} from "../../model/workspace/graph-person-camera";
import {
  toGraphPersonLabelZoom,
  toGraphPersonReadableBoxes,
  toGraphPersonReadableBoxesAt,
} from "../../model/workspace/graph-person-labels";
import { toGraphPersonRings } from "../../model/workspace/graph-person-rings";
import { useGraphScene } from "./graph-scene-context";

const PERSON_CAMERA_VIEW = {
  fitPadding: 0.06,
  maxZoom: 1,
  panInterpolate: "linear",
  revealMargin: 12,
} as const;

export type GraphPersonControlsPosition = "bottom-center" | "top-left" | "top-right";

export type GraphPersonCover = GraphPersonInsets;

export const GRAPH_PERSON_NO_COVER: GraphPersonCover = { bottom: 0, left: 0, right: 0, top: 0 };

export const GRAPH_PERSON_CONTROLS_COVER: Record<GraphPersonControlsPosition, GraphPersonCover> = {
  "bottom-center": { ...GRAPH_PERSON_NO_COVER, bottom: 64 },
  "top-left": { ...GRAPH_PERSON_NO_COVER, left: 64 },
  "top-right": { ...GRAPH_PERSON_NO_COVER, right: 64 },
};

export function toGraphPersonSelectionIds({
  connections,
  selection,
}: {
  connections: GraphSceneValue["connections"];
  selection: NonNullable<GraphSceneSelection>;
}): ReadonlySet<string> {
  if (selection.kind === "character") return new Set([selection.id]);
  const connection = connections.get(selection.id);
  return new Set(connection === undefined ? [] : [connection.sourceId, connection.targetId]);
}

export function useGraphPersonCamera() {
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const { characters, connections, selection } = useGraphScene();

  function toAnchorPoint(ids: ReadonlySet<string>): Nullable<RelationshipGraphPoint> {
    const points = [...ids].flatMap((id) => {
      const node = flow.getNode(id);
      return node === undefined ? [] : [node.position];
    });
    if (points.length === 0) return null;
    return {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    };
  }

  function toBoxes(ids: Nullable<ReadonlySet<string>>): GraphPersonBox[] {
    return toBoxEntries(ids).map(([, box]) => box);
  }

  function toBoxEntries(ids: Nullable<ReadonlySet<string>>): [string, GraphPersonBox][] {
    return [...store.getState().nodeLookup.values()].flatMap((node) => {
      if (ids !== null && !ids.has(node.id)) return [];
      const { height, width } = node.measured;
      if (height === undefined || width === undefined) return [];
      const { x, y } = node.internals.positionAbsolute;
      return [[node.id, { height, hop: characters.get(node.id)?.hop ?? null, width, x, y }]];
    });
  }

  function toArea(cover: GraphPersonCover): GraphPersonArea {
    const { height, width } = store.getState();
    return {
      height: Math.max(height - cover.top - cover.bottom, 1),
      width: Math.max(width - cover.left - cover.right, 1),
      x: cover.left,
      y: cover.top,
    };
  }

  function toOuterRing(): Nullable<GraphPersonOuterRing> {
    const nodes = flow.getNodes();
    const rings = toGraphPersonRings({
      hops: new Map(
        nodes.flatMap((node) => {
          const hop = characters.get(node.id)?.hop;
          return hop === undefined || hop === null ? [] : [[node.id, hop] as const];
        }),
      ),
      positions: new Map(nodes.map((node) => [node.id, node.position] as const)),
    });
    const [outer] = [...(rings?.radii ?? [])].sort((left, right) => right.radius - left.radius);
    return rings === null || outer === undefined
      ? null
      : { center: rings.center, radius: outer.radius };
  }

  function toZoomRange() {
    return { maxZoom: PERSON_CAMERA_VIEW.maxZoom, minZoom: store.getState().minZoom };
  }

  function initialize(cover: GraphPersonCover) {
    const viewport = toGraphPersonInitialViewport({
      area: toArea(cover),
      boxes: toBoxes(null),
      padding: PERSON_CAMERA_VIEW.fitPadding,
      ring: toOuterRing(),
      zoom: toZoomRange(),
    });
    if (viewport !== null) void flow.setViewport(viewport);
  }

  function fitAll({ cover, duration }: { cover: GraphPersonCover; duration: number }) {
    const bounds = toGraphPersonBounds({ boxes: toBoxes(null), ring: toOuterRing() });
    if (bounds === null) return;
    void flow.setViewport(
      fitGraphPersonBounds({
        area: toArea(cover),
        bounds,
        padding: PERSON_CAMERA_VIEW.fitPadding,
        zoom: toZoomRange(),
      }),
      { duration },
    );
  }

  function fitMap({
    cover,
    duration,
    labels,
  }: {
    cover: GraphPersonCover;
    duration: number;
    labels: GraphPersonLabels;
  }) {
    const bounds = toGraphPersonBounds({ boxes: toBoxes(null), ring: toOuterRing() });
    if (bounds === null) return;
    void flow.setViewport(
      fitGraphPersonMap({
        area: toArea(cover),
        bounds,
        labelBoxesAt: (zoom) =>
          toGraphPersonReadableBoxes(
            labels({ level: toGraphPersonDetailLevel(zoom), zoom: toGraphPersonLabelZoom(zoom) }),
          ),
        padding: PERSON_CAMERA_VIEW.fitPadding,
        zoom: toZoomRange(),
      }),
      { duration },
    );
  }

  function keepAnchor({
    cover,
    ids,
    next,
    previous,
    viewport,
  }: {
    cover: GraphPersonCover;
    ids: ReadonlySet<string>;
    next: GraphPersonPaneFrame;
    previous: GraphPersonPaneFrame;
    viewport: GraphPersonViewport;
  }): GraphPersonViewport {
    return keepGraphPersonScreenAnchor({
      anchor: toAnchorPoint(ids),
      area: toArea(cover),
      next,
      previous,
      viewport,
    });
  }

  function toReveal({
    cover,
    ids,
    labels,
    viewport,
  }: {
    cover: GraphPersonCover;
    ids: ReadonlySet<string>;
    labels: GraphPersonLabels;
    viewport: GraphPersonViewport;
  }): Nullable<GraphPersonViewport> {
    const margin = PERSON_CAMERA_VIEW.revealMargin;
    const labelBoxes = toGraphPersonReadableBoxesAt({ ids, labels, zoom: viewport.zoom });
    return toGraphPersonRevealViewport({
      area: toArea({
        bottom: cover.bottom + margin,
        left: cover.left + margin,
        right: cover.right + margin,
        top: cover.top + margin,
      }),
      targets: toGraphPersonRevealTargets(
        toBoxEntries(ids).map(([id, box]) => ({ box, label: labelBoxes.get(id) ?? null })),
      ),
      viewport,
    });
  }

  function resume({
    cover,
    labels,
    rootId,
    viewport,
  }: {
    cover: GraphPersonCover;
    labels: GraphPersonLabels;
    rootId: string;
    viewport: GraphPersonViewport;
  }) {
    const selected =
      selection === null ? null : toGraphPersonSelectionIds({ connections, selection });
    const ids = selected === null || selected.size === 0 ? new Set([rootId]) : selected;
    void flow.setViewport(toReveal({ cover, ids, labels, viewport }) ?? viewport);
  }

  function center({
    cover,
    duration,
    id,
  }: {
    cover: GraphPersonCover;
    duration: number;
    id: string;
  }) {
    const node = flow.getNode(id);
    if (node === undefined) return;
    const area = toArea(cover);
    const zoom = flow.getZoom();
    void flow.setViewport(
      {
        x: area.x + area.width / 2 - node.position.x * zoom,
        y: area.y + area.height / 2 - node.position.y * zoom,
        zoom,
      },
      { duration, interpolate: PERSON_CAMERA_VIEW.panInterpolate },
    );
  }

  return { center, fitAll, fitMap, initialize, keepAnchor, resume, toReveal };
}
