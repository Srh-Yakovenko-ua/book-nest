import type { CharacterGraphClusterView, CharacterGraphView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkScene } from "./graph-network-scene";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { buildNetworkIndex } from "./graph-network-index";
import { layoutNetworkScene } from "./graph-network-layout";
import { layoutNetworkSceneOnce, toNetworkLayoutKey } from "./graph-network-layout-cache";
import { buildNetworkScene } from "./graph-network-scene";

const GROUPS = ["oak", "ash", "elm", "fir", "yew", "bay", "box", "ivy", "pine", "teak"] as const;

const CHAIN_LINKS = GROUPS.slice(1).map((group, position): [string, string] => [
  `${GROUPS[position] ?? group}-01`,
  `${group}-01`,
]);

const SECOND_LINKS: [string, string][] = [
  ["oak-01", "oak-02"],
  ["oak-02", "ash-01"],
];

describe("layoutNetworkSceneOnce", () => {
  it("lays a scene out the same way as a fresh layout", () => {
    const graph = chainGraph();
    const scene = sceneOf({ focus: "oak", graph });

    expect(layoutNetworkSceneOnce({ graph, scene })).toEqual(layoutNetworkScene(scene));
  });

  it("returns the positions it already made for a scene rebuilt from the same response", () => {
    const graph = chainGraph();
    const first = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: "oak", graph }) });

    expect(layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: "oak", graph }) })).toBe(first);
  });

  it("lays the map out again when another group is focused", () => {
    const graph = chainGraph();
    const oak = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: "oak", graph }) });
    const ash = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: "ash", graph }) });

    expect(ash).not.toBe(oak);
    expect(ash).toEqual(layoutNetworkScene(sceneOf({ focus: "ash", graph })));
  });

  it("does not reuse positions made for another response", () => {
    const first = chainGraph();
    const second = chainGraph();
    const made = layoutNetworkSceneOnce({
      graph: first,
      scene: sceneOf({ focus: null, graph: first }),
    });

    expect(
      layoutNetworkSceneOnce({ graph: second, scene: sceneOf({ focus: null, graph: second }) }),
    ).not.toBe(made);
  });

  it("lays the oldest scene out again after eight newer scenes of the same response", () => {
    const graph = chainGraph();
    const first = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[0], graph }) });
    for (const group of GROUPS.slice(1, 9)) {
      layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: group, graph }) });
    }

    expect(layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[0], graph }) })).not.toBe(
      first,
    );
  });

  it("keeps the positions of the last eight scenes of a response", () => {
    const graph = chainGraph();
    const second = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[1], graph }) });
    for (const group of GROUPS.slice(2, 9)) {
      layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: group, graph }) });
    }

    expect(layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[1], graph }) })).toBe(
      second,
    );
  });

  it("keeps a scene used again while newer scenes evict the least recently used one", () => {
    const graph = chainGraph();
    const first = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[0], graph }) });
    const second = layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[1], graph }) });
    for (const group of GROUPS.slice(2, 8)) {
      layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: group, graph }) });
    }
    layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[0], graph }) });
    layoutNetworkSceneOnce({ graph, scene: sceneOf({ focus: GROUPS[8], graph }) });

    const reusedFirst = layoutNetworkSceneOnce({
      graph,
      scene: sceneOf({ focus: GROUPS[0], graph }),
    });
    const relaidSecond = layoutNetworkSceneOnce({
      graph,
      scene: sceneOf({ focus: GROUPS[1], graph }),
    });

    expect(reusedFirst).toBe(first);
    expect(relaidSecond).not.toBe(second);
  });
});

describe("toNetworkLayoutKey", () => {
  it("gives the same key to scenes rebuilt from equal responses", () => {
    const first = chainGraph();
    const second = chainGraph();

    expect(toNetworkLayoutKey(sceneOf({ focus: "oak", graph: first }))).toBe(
      toNetworkLayoutKey(sceneOf({ focus: "oak", graph: second })),
    );
  });

  it("changes the key of a group map once a pair inside it is added", () => {
    const before = chainGraph();
    const after = graphOf([...CHAIN_LINKS, ...SECOND_LINKS]);

    expect(toNetworkLayoutKey(sceneOf({ focus: "oak", graph: after }))).not.toBe(
      toNetworkLayoutKey(sceneOf({ focus: "oak", graph: before })),
    );
  });

  it("changes the overview key once two groups gain another pair", () => {
    const before = chainGraph();
    const after = graphOf([...CHAIN_LINKS, ["oak-02", "ash-01"]]);

    expect(toNetworkLayoutKey(sceneOf({ focus: null, graph: after }))).not.toBe(
      toNetworkLayoutKey(sceneOf({ focus: null, graph: before })),
    );
  });
});

function chainGraph(): CharacterGraphView {
  return graphOf(CHAIN_LINKS);
}

function graphOf(links: readonly (readonly [string, string])[]): CharacterGraphView {
  const groupOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
  const memberIds = [...new Set(links.flat())];
  return makeRelationshipGraph({
    clusters: [...new Set(memberIds.map(groupOf))].map(toGroupCluster),
    edges: links.map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: memberIds.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
  });
}

function sceneOf({
  focus,
  graph,
}: {
  focus: Nullable<string>;
  graph: CharacterGraphView;
}): NetworkScene {
  return buildNetworkScene({
    focusBucketId: focus === null ? null : `cluster:group:${focus}`,
    index: buildNetworkIndex({ graph }),
  });
}

function toGroupCluster(id: string): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size: 1 };
}
