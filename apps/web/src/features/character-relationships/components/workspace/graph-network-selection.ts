import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NetworkAggregateLink } from "../../model/workspace/graph-network-index";
import type { NetworkScene } from "../../model/workspace/graph-network-scene";
import type { GraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type {
  GraphSceneSelection,
  GraphSceneSelectionKind,
  GraphSceneValue,
} from "./graph-scene-context";

import { toGraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";

export type NetworkHighlightTarget = { id: string; kind: GraphSceneSelectionKind };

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

export function toNetworkEmphasis({
  aggregates,
  hover,
  presentation,
  scene,
  selection,
}: {
  aggregates: ReadonlyMap<string, NetworkAggregateLink>;
  hover: Nullable<NetworkHighlightTarget>;
  presentation: GraphWorkspacePresentation;
  scene: NetworkScene;
  selection: GraphSceneSelection;
}): Nullable<GraphPersonEmphasis> {
  const canvas = { aggregates, presentation, scene };
  const selected = selection === null ? null : toTargetEmphasis({ ...canvas, target: selection });
  if (selected !== null) return selected;
  return hover === null ? null : toTargetEmphasis({ ...canvas, target: hover });
}

export function toNetworkSelectionIds({
  aggregates,
  sceneValue,
  selection,
}: {
  aggregates: ReadonlyMap<string, NetworkAggregateLink>;
  sceneValue: GraphSceneValue;
  selection: GraphSceneSelection;
}): readonly string[] {
  if (selection === null) return [];
  switch (selection.kind) {
    case "aggregate": {
      const link = aggregates.get(selection.id);
      return link === undefined ? [] : [link.sourceId, link.targetId];
    }
    case "character":
      return sceneValue.characters.has(selection.id) ? [selection.id] : [];
    case "connection": {
      const connection = sceneValue.connections.get(selection.id);
      return connection === undefined ? [] : [connection.sourceId, connection.targetId];
    }
    case "group":
      return sceneValue.clusters.has(selection.id) ? [selection.id] : [];
    default:
      return assertNever(selection);
  }
}

function toIncidentEmphasis({
  base,
  id,
  links,
}: {
  base: Nullable<GraphPersonEmphasis>;
  id: string;
  links: readonly NetworkAggregateLink[];
}): GraphPersonEmphasis {
  const incident = links.filter((link) => link.sourceId === id || link.targetId === id);
  return {
    characterIds: new Set([
      id,
      ...(base?.characterIds ?? []),
      ...incident.flatMap((link) => [link.sourceId, link.targetId]),
    ]),
    connectionIds: new Set([...(base?.connectionIds ?? []), ...incident.map((link) => link.id)]),
  };
}

function toTargetEmphasis({
  aggregates,
  presentation,
  scene,
  target,
}: {
  aggregates: ReadonlyMap<string, NetworkAggregateLink>;
  presentation: GraphWorkspacePresentation;
  scene: NetworkScene;
  target: NetworkHighlightTarget;
}): Nullable<GraphPersonEmphasis> {
  const { connections } = presentation;
  switch (target.kind) {
    case "aggregate": {
      const link = aggregates.get(target.id);
      if (link === undefined) return null;
      return {
        characterIds: new Set([link.sourceId, link.targetId]),
        connectionIds: new Set([link.id]),
      };
    }
    case "character":
      if (!presentation.characters.has(target.id)) return null;
      return toIncidentEmphasis({
        base: toGraphPersonEmphasis({ connections, focus: { id: target.id, kind: "character" } }),
        id: target.id,
        links: scene.links,
      });
    case "connection":
      return toGraphPersonEmphasis({ connections, focus: { id: target.id, kind: "connection" } });
    case "group":
      if (!presentation.clusters.has(target.id)) return null;
      return toIncidentEmphasis({ base: null, id: target.id, links: scene.links });
    default:
      return assertNever(target.kind);
  }
}
