import type { CharacterGraphClusterView, CharacterGraphView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkExpansion } from "./graph-network-scene";
import type { GraphNetworkStatsScope } from "./graph-network-stats";
import type { GraphWorkspaceParams, NetworkGrouping } from "./graph-workspace-params";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "./graph-genealogy-scene";
import { EMPTY_NETWORK_EXPANSION } from "./graph-network-scene";
import { toGraphNetworkStats } from "./graph-network-stats";
import { EMPTY_PERSON_EXPANSION } from "./graph-person-scene";
import { TREE_SCENE } from "./graph-tree-scene";
import { buildGraphWorkspacePresentation } from "./graph-workspace-presentation";

const NETWORK_PARAMS: GraphWorkspaceParams = {
  categories: [],
  characterId: null,
  depth: 1,
  from: null,
  lines: "primary",
  networkFocus: null,
  networkGroup: "group",
  path: false,
  personMode: "map",
  to: null,
  treeDown: 2,
  treeLinks: ["marriages", "siblings", "guardians", "distant"],
  treeScope: "branch",
  treeUp: 2,
  types: [],
  view: "network",
};

const SMALL = makeRelationshipGraph({
  clusters: [group("north"), group("south"), group("west")],
  edges: [
    relation("e1", "north-1", "south-1"),
    relation("e2", "south-1", "north-1"),
    relation("e3", "north-1", "south-1"),
    relation("e4", "north-1", "north-2"),
  ],
  nodes: [
    member("north-1", "north"),
    member("north-2", "north"),
    member("south-1", "south"),
    member("west-1", "west"),
  ],
});

const WIDE_GROUP_IDS = Array.from({ length: 14 }, (_, offset) => groupIdOf(offset + 1));

const WIDE = makeRelationshipGraph({
  clusters: WIDE_GROUP_IDS.map(group),
  edges: Array.from({ length: 13 }, (_, offset) =>
    relation(`chain-${offset + 1}`, `${groupIdOf(offset + 1)}-1`, `${groupIdOf(offset + 2)}-1`),
  ),
  nodes: WIDE_GROUP_IDS.map((groupId) => member(`${groupId}-1`, groupId)),
});

describe("toGraphNetworkStats", () => {
  it("shows no stats when the map failed to load", () => {
    const presentation = presentationOf({ graph: SMALL });
    const stats = toGraphNetworkStats({ hasActiveFilters: false, isError: true, presentation });

    expect(stats).toBeNull();
  });

  it("shows the stats as loading until the map arrives", () => {
    const presentation = null;
    const stats = toGraphNetworkStats({ hasActiveFilters: false, isError: false, presentation });

    expect(stats).toEqual({ kind: "loading" });
  });

  it("shows no stats outside the whole network", () => {
    const presentation = presentationOf({
      graph: SMALL,
      params: { ...NETWORK_PARAMS, characterId: "north-1", view: "person" },
    });
    const stats = toGraphNetworkStats({ hasActiveFilters: false, isError: false, presentation });

    expect(stats).toBeNull();
  });

  it("shows no stats once the filters leave no character on the map", () => {
    const presentation = presentationOf({
      graph: { ...SMALL, clusters: [], edges: [], nodes: [] },
      params: { ...NETWORK_PARAMS, categories: ["family"] },
    });
    expect(presentation?.empty).toBe("filteredEmpty");

    const stats = toGraphNetworkStats({ hasActiveFilters: true, isError: false, presentation });

    expect(stats).toBeNull();
  });

  it("counts characters, groups and unique character pairs rather than relation records", () => {
    expect(statsOf({ graph: SMALL })).toEqual({
      kind: "ready",
      scope: "all",
      totals: { characters: 4, groups: 3, pairs: 2 },
    });
  });

  it.each<{ graph: CharacterGraphView; grouping: NetworkGrouping; label: string }>([
    { graph: SMALL, grouping: "components", label: "connected characters" },
    { graph: { ...SMALL, clusters: [] }, grouping: "group", label: "the fallback from groups" },
  ])("counts the groups of $label", ({ graph, grouping }) => {
    const stats = statsOf({ graph, params: { ...NETWORK_PARAMS, networkGroup: grouping } });

    expect(stats?.kind === "ready" ? stats.totals.groups : null).toBe(2);
  });

  it.each<{ expansion: NetworkExpansion; label: string; networkFocus: Nullable<string> }>([
    { expansion: EMPTY_NETWORK_EXPANSION, label: "the first twelve groups", networkFocus: null },
    {
      expansion: { ...EMPTY_NETWORK_EXPANSION, extraClusters: 1 },
      label: "every group",
      networkFocus: null,
    },
    {
      expansion: { ...EMPTY_NETWORK_EXPANSION, revealedBucketIds: ["cluster:group:g14"] },
      label: "a revealed group",
      networkFocus: null,
    },
    { expansion: EMPTY_NETWORK_EXPANSION, label: "a focused group", networkFocus: "g03" },
  ])("counts the whole network while the map shows $label", ({ expansion, networkFocus }) => {
    const stats = statsOf({ expansion, graph: WIDE, networkFocus });

    expect(stats?.kind === "ready" ? stats.totals : null).toEqual({
      characters: 14,
      groups: 14,
      pairs: 13,
    });
  });

  it.each<{ hasActiveFilters: boolean; scope: GraphNetworkStatsScope; truncated: boolean }>([
    { hasActiveFilters: false, scope: "all", truncated: false },
    { hasActiveFilters: true, scope: "filtered", truncated: false },
    { hasActiveFilters: false, scope: "partial", truncated: true },
    { hasActiveFilters: true, scope: "partialFiltered", truncated: true },
  ])(
    "scopes the counts as $scope with filters $hasActiveFilters and truncation $truncated",
    ({ hasActiveFilters, scope, truncated }) => {
      const graph: CharacterGraphView = {
        ...SMALL,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated },
      };
      const stats = statsOf({ graph, hasActiveFilters });

      expect(stats?.kind === "ready" ? stats.scope : null).toBe(scope);
    },
  );
});

function group(id: string): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size: 1 };
}

function groupIdOf(number: number): string {
  return `g${String(number).padStart(2, "0")}`;
}

function member(id: string, clusterId: string) {
  return makeRelationshipGraphNode({ clusterId, id });
}

function presentationOf({
  expansion = EMPTY_NETWORK_EXPANSION,
  graph,
  networkFocus = null,
  params = NETWORK_PARAMS,
}: {
  expansion?: NetworkExpansion;
  graph: CharacterGraphView;
  networkFocus?: Nullable<string>;
  params?: GraphWorkspaceParams;
}) {
  return buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    network: expansion,
    networkFocus,
    params,
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
}

function relation(id: string, source: string, target: string) {
  return makeRelationshipGraphEdge({ id, source, target });
}

function statsOf({
  hasActiveFilters = false,
  ...input
}: Parameters<typeof presentationOf>[0] & { hasActiveFilters?: boolean }) {
  return toGraphNetworkStats({
    hasActiveFilters,
    isError: false,
    presentation: presentationOf(input),
  });
}
