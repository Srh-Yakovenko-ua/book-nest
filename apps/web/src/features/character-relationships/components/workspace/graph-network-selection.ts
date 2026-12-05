import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NetworkAggregateLink, NetworkIndex } from "../../model/workspace/graph-network-index";
import type { NetworkScene } from "../../model/workspace/graph-network-scene";
import type { GraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphSceneSelection, GraphSceneSelectionKind } from "./graph-scene-context";

import { toGraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";

export type NetworkHighlightTarget = { id: string; kind: GraphSceneSelectionKind };

export type NetworkProjection = {
  edgeIds: ReadonlySet<string>;
  nodeIds: ReadonlySet<string>;
};

export type NetworkSelectionView = {
  emphasis: Nullable<GraphPersonEmphasis>;
  focusIds: readonly string[];
  selectedEdgeIds: ReadonlySet<string>;
};

type NetworkCanvas = {
  index: NetworkIndex;
  presentation: GraphWorkspacePresentation;
  scene: NetworkScene;
};

type ProjectedEdge = { id: string; sourceId: string; targetId: string };

const NETWORK_SELECTION = {
  linkKinds: new Set<GraphSceneSelectionKind>(["aggregate", "connection"]),
} as const;

export function isNetworkSelectionLive({
  network,
  selection,
}: {
  network: GraphNetworkPresentation;
  selection: NonNullable<GraphSceneSelection>;
}): boolean {
  const { index, scene } = network;
  switch (selection.kind) {
    case "aggregate":
      return [...index.bucketLinks, ...scene.links].some((link) => link.id === selection.id);
    case "character":
      return index.nodeById.has(selection.id);
    case "connection":
      return index.connectionById.has(selection.id);
    case "group":
      return index.bucketById.has(selection.id);
    default:
      return assertNever(selection);
  }
}

export function isNetworkSelectionOnCanvas({
  presentation,
  scene,
  selection,
}: {
  presentation: GraphWorkspacePresentation;
  scene: NetworkScene;
  selection: NonNullable<GraphSceneSelection>;
}): boolean {
  switch (selection.kind) {
    case "aggregate":
      return scene.links.some((link) => link.id === selection.id);
    case "character":
      return presentation.characters.has(selection.id);
    case "connection":
      return presentation.connections.some((connection) => connection.id === selection.id);
    case "group":
      return presentation.clusters.has(selection.id);
    default:
      return assertNever(selection);
  }
}

export function toNetworkProjection({
  index,
  presentation,
  scene,
  target,
}: NetworkCanvas & { target: NetworkHighlightTarget }): Nullable<NetworkProjection> {
  switch (target.kind) {
    case "aggregate": {
      const link = scene.links.find((entry) => entry.id === target.id);
      if (link !== undefined) return toEdgesProjection([link]);
      const bucketLink = index.bucketLinks.find((entry) => entry.id === target.id);
      if (bucketLink === undefined) return null;
      return toPairsProjection({ connectionIds: bucketLink.connectionIds, presentation, scene });
    }
    case "character":
      if (!presentation.characters.has(target.id)) return null;
      return toIncidentProjection({
        base: toGraphPersonEmphasis({
          connections: presentation.connections,
          focus: { id: target.id, kind: "character" },
        }),
        id: target.id,
        links: scene.links,
      });
    case "connection":
      return toPairsProjection({ connectionIds: [target.id], presentation, scene });
    case "group":
      if (!presentation.clusters.has(target.id)) return null;
      return toIncidentProjection({ base: null, id: target.id, links: scene.links });
    default:
      return assertNever(target.kind);
  }
}

export function toNetworkSelectionView({
  hover,
  index,
  presentation,
  scene,
  selection,
}: NetworkCanvas & {
  hover: Nullable<NetworkHighlightTarget>;
  selection: GraphSceneSelection;
}): NetworkSelectionView {
  const canvas = { index, presentation, scene };
  const selected =
    selection === null ? null : toNetworkProjection({ ...canvas, target: selection });
  if (selection === null || selected === null) {
    const hovered = hover === null ? null : toNetworkProjection({ ...canvas, target: hover });
    return {
      emphasis: hovered === null ? null : toProjectionEmphasis(hovered),
      focusIds: [],
      selectedEdgeIds: new Set<string>(),
    };
  }
  const isLinkSelection = NETWORK_SELECTION.linkKinds.has(selection.kind);
  return {
    emphasis: toProjectionEmphasis(selected),
    focusIds: isLinkSelection ? [...selected.nodeIds] : [selection.id],
    selectedEdgeIds: isLinkSelection ? selected.edgeIds : new Set<string>(),
  };
}

function toEdgesProjection(edges: readonly ProjectedEdge[]): Nullable<NetworkProjection> {
  if (edges.length === 0) return null;
  return {
    edgeIds: new Set(edges.map((edge) => edge.id)),
    nodeIds: new Set(edges.flatMap((edge) => [edge.sourceId, edge.targetId])),
  };
}

function toIncidentProjection({
  base,
  id,
  links,
}: {
  base: Nullable<GraphPersonEmphasis>;
  id: string;
  links: readonly NetworkAggregateLink[];
}): NetworkProjection {
  const incident = links.filter((link) => link.sourceId === id || link.targetId === id);
  return {
    edgeIds: new Set([...(base?.connectionIds ?? []), ...incident.map((link) => link.id)]),
    nodeIds: new Set([
      id,
      ...(base?.characterIds ?? []),
      ...incident.flatMap((link) => [link.sourceId, link.targetId]),
    ]),
  };
}

function toPairsProjection({
  connectionIds,
  presentation,
  scene,
}: {
  connectionIds: readonly string[];
  presentation: GraphWorkspacePresentation;
  scene: NetworkScene;
}): Nullable<NetworkProjection> {
  const wanted = new Set(connectionIds);
  return toEdgesProjection([
    ...presentation.connections.filter((connection) => wanted.has(connection.id)),
    ...scene.links.filter((link) => link.connectionIds.some((id) => wanted.has(id))),
  ]);
}

function toProjectionEmphasis(projection: NetworkProjection): GraphPersonEmphasis {
  return { characterIds: projection.nodeIds, connectionIds: projection.edgeIds };
}
