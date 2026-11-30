import type { CharacterGraphView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkIndex } from "./graph-network-index";
import type { NetworkGrouping } from "./graph-workspace-params";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { buildNetworkIndex } from "./graph-network-index";
import {
  findRecomposedNetworkGroups,
  isSameNetworkTracking,
  toNetworkTrackedGroups,
} from "./graph-network-tracking";

const FRAGMENT = {
  a: "cluster:components:a1",
  b: "cluster:components:b1",
} as const;

const CHAINED = linkedGraph([
  ["a1", "a2"],
  ["a2", "a3"],
  ["b1", "b2"],
]);

const CLOSED_LOOP = linkedGraph([
  ["a1", "a2"],
  ["a2", "a3"],
  ["a1", "a3"],
  ["b1", "b2"],
]);

const SPLIT = linkedGraph([
  ["a1", "a2"],
  ["b1", "b2"],
]);

const MERGED = linkedGraph([
  ["a1", "a2"],
  ["a2", "a3"],
  ["a3", "b1"],
  ["b1", "b2"],
]);

describe("toNetworkTrackedGroups", () => {
  it.each<{ graph: CharacterGraphView; grouping: NetworkGrouping }>([
    { graph: CHAINED, grouping: "importance" },
    {
      graph: {
        ...CHAINED,
        clusters: [{ groupType: "family", id: "north", kind: "group", name: "North", size: 5 }],
      },
      grouping: "group",
    },
  ])("tracks nothing while the map is grouped by $grouping", ({ graph, grouping }) => {
    const index = buildNetworkIndex({ graph, grouping });
    const bucketIds = index.buckets.map((bucket) => bucket.id);

    expect(toNetworkTrackedGroups({ bucketIds, index })).toEqual([]);
  });

  it("tracks the fragments when named groups fall back to connected characters", () => {
    const index = buildNetworkIndex({ graph: CHAINED, grouping: "group" });

    expect(trackedIds({ bucketIds: [FRAGMENT.a], index })).toEqual([FRAGMENT.a]);
  });

  it("tracks the focused group and the selected group once each", () => {
    const bucketIds = [FRAGMENT.a, FRAGMENT.b, FRAGMENT.a];
    const index = fragmentsOf(CHAINED);

    expect(trackedIds({ bucketIds, index })).toEqual([FRAGMENT.a, FRAGMENT.b]);
  });

  it("skips an empty slot and an id that is no group of the map", () => {
    const bucketIds = [null, "cluster:components:zz", FRAGMENT.b];

    expect(trackedIds({ bucketIds, index: fragmentsOf(CHAINED) })).toEqual([FRAGMENT.b]);
  });
});

describe("findRecomposedNetworkGroups", () => {
  it("reports a tracked group whose characters changed", () => {
    const recomposed = recomposedAfter({ bucketIds: [FRAGMENT.a, FRAGMENT.b], graph: SPLIT });

    expect(recomposed).toEqual([FRAGMENT.a]);
  });

  it("reports nothing when only the relations inside a group changed", () => {
    const bucketIds = [FRAGMENT.a, FRAGMENT.b];

    expect(recomposedAfter({ bucketIds, graph: CLOSED_LOOP })).toEqual([]);
  });

  it("reports nothing for a tracked group that no longer exists", () => {
    expect(recomposedAfter({ bucketIds: [FRAGMENT.b], graph: MERGED })).toEqual([]);
  });
});

describe("isSameNetworkTracking", () => {
  it("treats the tracking of the same groups with the same characters as unchanged", () => {
    const left = toNetworkTrackedGroups({ bucketIds: [FRAGMENT.a], index: fragmentsOf(CHAINED) });
    const right = toNetworkTrackedGroups({
      bucketIds: [FRAGMENT.a],
      index: fragmentsOf(CLOSED_LOOP),
    });

    expect(isSameNetworkTracking({ left, right })).toBe(true);
  });

  it("treats a group with other characters as a change", () => {
    const left = toNetworkTrackedGroups({ bucketIds: [FRAGMENT.a], index: fragmentsOf(CHAINED) });
    const right = toNetworkTrackedGroups({ bucketIds: [FRAGMENT.a], index: fragmentsOf(SPLIT) });

    expect(isSameNetworkTracking({ left, right })).toBe(false);
  });
});

function fragmentsOf(graph: CharacterGraphView): NetworkIndex {
  return buildNetworkIndex({ graph, grouping: "components" });
}

function linkedGraph(pairs: readonly (readonly [string, string])[]): CharacterGraphView {
  return makeRelationshipGraph({
    edges: pairs.map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: ["a1", "a2", "a3", "b1", "b2"].map((id) => makeRelationshipGraphNode({ id })),
  });
}

function recomposedAfter({
  bucketIds,
  graph,
}: {
  bucketIds: readonly string[];
  graph: CharacterGraphView;
}): string[] {
  const tracked = toNetworkTrackedGroups({ bucketIds, index: fragmentsOf(CHAINED) });
  return [...findRecomposedNetworkGroups({ index: fragmentsOf(graph), tracked })];
}

function trackedIds(input: Parameters<typeof toNetworkTrackedGroups>[0]): string[] {
  return toNetworkTrackedGroups(input).map((group) => group.bucketId);
}
