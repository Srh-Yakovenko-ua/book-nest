import type { CharacterGraphView } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NetworkAggregateLink } from "./graph-network-index";
import type { NetworkScene } from "./graph-network-scene";
import type { GraphWorkspacePositions } from "./graph-workspace-layout";

import { layoutNetworkScene } from "./graph-network-layout";

const NETWORK_LAYOUT_CACHE = { limit: 8 } as const;

const layoutsByGraph = new WeakMap<CharacterGraphView, Map<string, GraphWorkspacePositions>>();

export function layoutNetworkSceneOnce({
  graph,
  scene,
}: {
  graph: CharacterGraphView;
  scene: NetworkScene;
}): GraphWorkspacePositions {
  const key = toNetworkLayoutKey(scene);
  const layouts = layoutsByGraph.get(graph) ?? new Map<string, GraphWorkspacePositions>();
  const cached = layouts.get(key);
  if (cached !== undefined) {
    layouts.delete(key);
    layouts.set(key, cached);
    return cached;
  }
  const positions = layoutNetworkScene(scene);
  const oldest = layouts.keys().next();
  if (layouts.size >= NETWORK_LAYOUT_CACHE.limit && oldest.done !== true) {
    layouts.delete(oldest.value);
  }
  layouts.set(key, positions);
  layoutsByGraph.set(graph, layouts);
  return positions;
}

export function toNetworkLayoutKey(scene: NetworkScene): string {
  switch (scene.kind) {
    case "focus":
      return JSON.stringify([
        scene.kind,
        scene.bucket.id,
        scene.memberIds,
        scene.neighbors.map((neighbor) => neighbor.id),
        scene.connections.map((connection) => [connection.sourceId, connection.targetId]),
        toLinkKeys(scene.links),
      ]);
    case "overview":
      return JSON.stringify([
        scene.kind,
        scene.buckets.map((bucket) => [bucket.id, bucket.memberIds.length]),
        toLinkKeys(scene.links),
      ]);
    default:
      return assertNever(scene);
  }
}

function toLinkKeys(links: readonly NetworkAggregateLink[]) {
  return links.map((link) => [link.sourceId, link.targetId, link.pairCount]);
}
