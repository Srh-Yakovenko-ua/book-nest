import type {
  CharacterGraphClusterView,
  CharacterGraphNodeView,
  CharacterGraphView,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkBlockedTarget, NetworkFilterKind } from "./graph-network-filters";
import type { NetworkBucketLabel } from "./graph-network-index";
import type { GraphNetworkFilters, GraphNetworkFilterValues } from "./graph-workspace-params";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import {
  filterNetworkGraph,
  toNetworkBlockingFilters,
  toNetworkGroupFilterOptions,
  toNetworkRole,
  withoutNetworkFilters,
} from "./graph-network-filters";
import { buildNetworkIndex } from "./graph-network-index";

const SHOUTING_GROUP = {
  id: "F3F3F3F3-0000-4000-8000-00000000000A",
  key: "f3f3f3f3-0000-4000-8000-00000000000a",
} as const;

const NETWORK = makeRelationshipGraph({
  clusters: [group("north", 2), group("south", 2)],
  edges: [
    relation("north-01", "south-01"),
    relation("north-01", "north-02"),
    relation("south-01", "stray-01"),
    relation("north-02", "south-02"),
    relation("stray-01", "lost-01"),
  ],
  nodes: [
    character("north-01", { clusterId: "north", importance: "central" }),
    character("north-02", { clusterId: "north", importance: null }),
    character("south-01", { clusterId: "south", importance: "major" }),
    character("south-02", { clusterId: "south", importance: "not_specified" }),
    character("stray-01", { clusterId: null, importance: "major" }),
    character("lost-01", { clusterId: "lost-cluster", importance: "episodic" }),
  ],
});

const UNFILTERED = buildNetworkIndex({ graph: NETWORK });

const NORTH_ONLY = buildNetworkIndex({ graph: filteredBy({ networkGroups: ["north"] }) });

const FETCHED_WITHOUT_STRAYS = ["north-01", "north-02", "south-01", "south-02"];

describe("filterNetworkGraph", () => {
  it("returns the graph untouched while no group or role is selected", () => {
    expect(filteredBy({})).toBe(NETWORK);
  });

  it("keeps the characters of any selected group", () => {
    expect(idsOf(filteredBy({ networkGroups: ["north", "south"] }))).toEqual({
      edgeIds: ["edge:north-01:south-01", "edge:north-01:north-02", "edge:north-02:south-02"],
      nodeIds: ["north-01", "north-02", "south-01", "south-02"],
    });
  });

  it("keeps only the characters that match both a selected group and a selected role", () => {
    const graph = filteredBy({
      networkGroups: ["north", "south"],
      networkRoles: ["major", "not_specified"],
    });

    expect(idsOf(graph)).toEqual({
      edgeIds: ["edge:north-02:south-02"],
      nodeIds: ["north-02", "south-01", "south-02"],
    });
  });

  it("keeps only the characters without a group for the ungrouped key", () => {
    const graph = filteredBy({ networkGroups: ["none"] });

    expect({ clusters: graph.clusters, ...idsOf(graph) }).toEqual({
      clusters: [],
      edgeIds: ["edge:stray-01:lost-01"],
      nodeIds: ["stray-01", "lost-01"],
    });
  });

  it("matches the characters without a stated role to the unspecified role", () => {
    expect(idsOf(filteredBy({ networkRoles: ["not_specified"] }))).toEqual({
      edgeIds: ["edge:north-02:south-02"],
      nodeIds: ["north-02", "south-02"],
    });
  });

  it("drops every relation that leads to a character outside the selected group", () => {
    expect(idsOf(filteredBy({ networkGroups: ["north"] }))).toEqual({
      edgeIds: ["edge:north-01:north-02"],
      nodeIds: ["north-01", "north-02"],
    });
  });

  it("recounts the group sizes and drops the groups left without characters", () => {
    expect(filteredBy({ networkRoles: ["central", "major"] }).clusters).toEqual([
      group("north", 1),
      group("south", 1),
    ]);
  });

  it("drops a group none of whose characters has a selected role", () => {
    expect(filteredBy({ networkRoles: ["central"] }).clusters).toEqual([group("north", 1)]);
  });

  it("matches a group whose id arrives in upper case by its lower-case key", () => {
    const graph = makeRelationshipGraph({
      clusters: [group(SHOUTING_GROUP.id, 1)],
      edges: [],
      nodes: [character("kaer-01", { clusterId: SHOUTING_GROUP.id })],
    });

    const filtered = filteredBy({ networkGroups: [SHOUTING_GROUP.key] }, graph);

    expect(idsOf(filtered).nodeIds).toEqual(["kaer-01"]);
  });

  it("keeps the truncation of a partial response after filtering", () => {
    const partial: CharacterGraphView = {
      ...NETWORK,
      hiddenContent: { hasHiddenEdges: false, hasLockedEdges: true, truncated: true },
    };

    expect(filteredBy({ networkGroups: ["north"] }, partial).hiddenContent).toEqual({
      hasHiddenEdges: false,
      hasLockedEdges: true,
      truncated: true,
    });
  });
});

describe("toNetworkRole", () => {
  it.each([
    { importance: null, role: "not_specified" },
    { importance: "not_specified", role: "not_specified" },
    { importance: "major", role: "major" },
  ] as const)("reads the importance $importance as the role $role", ({ importance, role }) => {
    expect(toNetworkRole({ importance })).toBe(role);
  });
});

describe("toNetworkBlockingFilters", () => {
  it.each<{ label: string; target: NetworkBlockedTarget }>([
    { label: "a character", target: characterTarget("south-01") },
    { label: "a group", target: groupTarget("south") },
  ])("names only the group filter for $label outside the selected groups", ({ target }) => {
    const kinds = blockingOf({
      filters: { networkGroups: ["north"], networkRoles: ["major"] },
      target,
    });

    expect(kinds).toEqual(["groups"]);
  });

  it("names only the role filter for a character of the server graph with another role", () => {
    const kinds = blockingOf({
      fetchedIds: FETCHED_WITHOUT_STRAYS,
      filters: { categories: ["family"], networkGroups: ["north"], networkRoles: ["central"] },
      target: characterTarget("north-02"),
    });

    expect(kinds).toEqual(["roles"]);
  });

  it("names only the role filter for a group whose characters all have other roles", () => {
    const kinds = blockingOf({
      filters: { networkGroups: ["north", "south"], networkRoles: ["major"] },
      target: groupTarget("north"),
    });

    expect(kinds).toEqual(["roles"]);
  });

  it.each<{ filter: Partial<GraphNetworkFilterValues>; label: string }>([
    { filter: { categories: ["family"] }, label: "category" },
    { filter: { types: ["friend_of"] }, label: "type" },
  ])(
    "names only the relationship filters for a character the server omits under a $label filter",
    ({ filter }) => {
      const kinds = blockingOf({
        fetchedIds: FETCHED_WITHOUT_STRAYS,
        filters: { ...filter, networkGroups: ["none"], networkRoles: ["major"] },
        target: characterTarget("stray-01"),
      });

      expect(kinds).toEqual(["relationships"]);
    },
  );

  it("names every filter that hides the character at once", () => {
    const kinds = blockingOf({
      fetchedIds: FETCHED_WITHOUT_STRAYS,
      filters: { categories: ["family"], networkGroups: ["north"], networkRoles: ["central"] },
      target: characterTarget("stray-01"),
    });

    expect(kinds).toEqual(["relationships", "groups", "roles"]);
  });

  it("names no filter while none is active", () => {
    expect(blockingOf({ filters: {}, target: characterTarget("north-01") })).toEqual([]);
  });

  it("offers every active filter when none of them hides the character", () => {
    const kinds = blockingOf({
      filters: { networkGroups: ["north"], networkRoles: ["central"] },
      target: characterTarget("north-01"),
    });

    expect(kinds).toEqual(["groups", "roles"]);
  });
});

describe("withoutNetworkFilters", () => {
  it.each<{
    expected: GraphNetworkFilterValues;
    kinds: NetworkFilterKind[];
    label: string;
  }>([
    {
      expected: {
        categories: ["family"],
        networkGroups: [],
        networkRoles: ["major"],
        types: ["spouse_of"],
      },
      kinds: ["groups"],
      label: "the group filter",
    },
    {
      expected: {
        categories: ["family"],
        networkGroups: ["north"],
        networkRoles: [],
        types: ["spouse_of"],
      },
      kinds: ["roles"],
      label: "the role filter",
    },
    {
      expected: { categories: [], networkGroups: ["north"], networkRoles: ["major"], types: [] },
      kinds: ["relationships"],
      label: "the categories and types",
    },
    {
      expected: { categories: [], networkGroups: [], networkRoles: [], types: [] },
      kinds: ["relationships", "groups", "roles"],
      label: "every filter",
    },
    {
      expected: {
        categories: ["family"],
        networkGroups: ["north"],
        networkRoles: ["major"],
        types: ["spouse_of"],
      },
      kinds: [],
      label: "nothing",
    },
  ])("clears $label and keeps the other filters", ({ expected, kinds }) => {
    const filters: GraphNetworkFilterValues = {
      categories: ["family"],
      networkGroups: ["north"],
      networkRoles: ["major"],
      types: ["spouse_of"],
    };

    expect(withoutNetworkFilters({ filters, kinds })).toEqual(expected);
  });
});

describe("toNetworkGroupFilterOptions", () => {
  it("offers every group of the unfiltered map while a group filter narrows it", () => {
    const options = toNetworkGroupFilterOptions({
      labelOf,
      scopes: [UNFILTERED, NORTH_ONLY],
      selected: ["north"],
    });

    expect(options).toEqual([
      { key: "north", label: "north" },
      { key: "south", label: "south" },
      { key: "none", label: "No group" },
    ]);
  });

  it("keeps a selected group no scope holds so its filter can still be cleared", () => {
    const options = toNetworkGroupFilterOptions({
      labelOf,
      scopes: [NORTH_ONLY],
      selected: ["none", "north", "west"],
    });

    expect(options).toEqual([
      { key: "north", label: "north" },
      { key: "west", label: "Unnamed group" },
      { key: "none", label: "No group" },
    ]);
  });
});

function blockingOf({
  fetchedIds,
  filters,
  target,
}: {
  fetchedIds?: readonly string[];
  filters: Partial<GraphNetworkFilterValues>;
  target: NetworkBlockedTarget;
}): NetworkFilterKind[] {
  return toNetworkBlockingFilters({
    fetchedIds: fetchedIds === undefined ? null : new Set(fetchedIds),
    filters: { categories: [], networkGroups: [], networkRoles: [], types: [], ...filters },
    scope: UNFILTERED,
    target,
  });
}

function character(
  id: string,
  overrides: Partial<CharacterGraphNodeView> = {},
): CharacterGraphNodeView {
  return makeRelationshipGraphNode({ id, ...overrides });
}

function characterTarget(id: string): NetworkBlockedTarget {
  const node = UNFILTERED.nodeById.get(id);
  if (node === undefined) throw new Error(`no character ${id}`);
  return { kind: "character", node };
}

function filteredBy(
  filters: Partial<GraphNetworkFilters>,
  graph: CharacterGraphView = NETWORK,
): CharacterGraphView {
  return filterNetworkGraph({
    filters: { networkGroups: [], networkRoles: [], ...filters },
    graph,
  });
}

function group(id: string, size: number): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size };
}

function groupTarget(key: string): NetworkBlockedTarget {
  const bucket = UNFILTERED.buckets.find((entry) => entry.key === key);
  if (bucket === undefined) throw new Error(`no group ${key}`);
  return { bucket, kind: "group" };
}

function idsOf(graph: CharacterGraphView) {
  return {
    edgeIds: graph.edges.map((edge) => edge.id),
    nodeIds: graph.nodes.map((node) => node.id),
  };
}

function labelOf(label: NetworkBucketLabel): string {
  if (label.kind === "ungrouped") return "No group";
  return label.name ?? "Unnamed group";
}

function relation(source: string, target: string) {
  return makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target });
}
