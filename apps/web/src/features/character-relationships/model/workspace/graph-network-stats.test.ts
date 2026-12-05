import type { CharacterGraphClusterView, CharacterGraphView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphNetworkStatsScope, GraphNetworkTotals } from "./graph-network-stats";
import type { GraphWorkspaceParams } from "./graph-workspace-params";
import type { GraphPresentationNotice } from "./graph-workspace-presentation";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "./graph-genealogy-scene";
import { toGraphNetworkStats, toGraphNetworkStatsScope } from "./graph-network-stats";
import { EMPTY_PERSON_EXPANSION } from "./graph-person-scene";
import { TREE_SCENE } from "./graph-tree-scene";
import { countGraphNetworkFilters } from "./graph-workspace-params";
import { buildGraphWorkspacePresentation } from "./graph-workspace-presentation";

const NETWORK_PARAMS: GraphWorkspaceParams = {
  categories: [],
  characterId: null,
  depth: 1,
  from: null,
  lines: "primary",
  networkFocus: null,
  networkGroup: null,
  networkGroups: [],
  networkRoles: [],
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

  it.each<{ graph: CharacterGraphView; label: string; totals: GraphNetworkTotals }>([
    {
      graph: {
        ...SMALL,
        nodes: [...SMALL.nodes, makeRelationshipGraphNode({ clusterId: null, id: "stray-1" })],
      },
      label: "a character without a group",
      totals: { characters: 5, groups: 3, pairs: 2 },
    },
    {
      graph: { ...SMALL, clusters: [] },
      label: "a network without named groups",
      totals: { characters: 4, groups: 0, pairs: 2 },
    },
  ])("counts only the real groups next to $label", ({ graph, totals }) => {
    const stats = statsOf({ graph });

    expect(stats?.kind === "ready" ? stats.totals : null).toEqual(totals);
  });

  it.each<{ label: string; networkFocus: Nullable<string> }>([
    { label: "every group", networkFocus: null },
    { label: "a focused group", networkFocus: "g03" },
  ])("counts the whole network while the map shows $label", ({ networkFocus }) => {
    const stats = statsOf({ graph: WIDE, networkFocus });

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

  it.each<{ scope: GraphNetworkStatsScope; truncated: boolean }>([
    { scope: "filtered", truncated: false },
    { scope: "partialFiltered", truncated: true },
  ])(
    "counts a map narrowed by a group filter alone as $scope with truncation $truncated",
    ({ scope, truncated }) => {
      const params: GraphWorkspaceParams = { ...NETWORK_PARAMS, networkGroups: ["north"] };
      const graph: CharacterGraphView = {
        ...SMALL,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated },
      };
      const stats = statsOf({
        graph,
        hasActiveFilters: countGraphNetworkFilters(params) > 0,
        params,
      });

      expect(stats).toEqual({
        kind: "ready",
        scope,
        totals: { characters: 2, groups: 1, pairs: 1 },
      });
    },
  );
});

describe("toGraphNetworkStatsScope", () => {
  it.each<{
    hasActiveFilters: boolean;
    label: string;
    notices: GraphPresentationNotice[];
    scope: GraphNetworkStatsScope;
  }>([
    { hasActiveFilters: false, label: "an unfiltered whole map", notices: [], scope: "all" },
    {
      hasActiveFilters: false,
      label: "an unfiltered map with locked links",
      notices: ["locked"],
      scope: "all",
    },
    {
      hasActiveFilters: true,
      label: "a filtered whole map",
      notices: ["locked"],
      scope: "filtered",
    },
    {
      hasActiveFilters: false,
      label: "an unfiltered truncated map",
      notices: ["networkTruncated", "locked"],
      scope: "partial",
    },
    {
      hasActiveFilters: true,
      label: "a filtered truncated map",
      notices: ["locked", "networkTruncated"],
      scope: "partialFiltered",
    },
  ])("scopes $label as $scope", ({ hasActiveFilters, notices, scope }) => {
    expect(toGraphNetworkStatsScope({ hasActiveFilters, notices })).toBe(scope);
  });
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
  graph,
  networkFocus = null,
  params = NETWORK_PARAMS,
}: {
  graph: CharacterGraphView;
  networkFocus?: Nullable<string>;
  params?: GraphWorkspaceParams;
}) {
  return buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    networkFocus,
    networkGroups: "some",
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
