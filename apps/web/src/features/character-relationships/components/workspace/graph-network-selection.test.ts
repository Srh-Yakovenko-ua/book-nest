import type { CharacterGraphClusterView, CharacterGraphView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { GraphSceneSelection, GraphSceneValue } from "./graph-scene-context";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "../../model/workspace/graph-genealogy-scene";
import { EMPTY_NETWORK_EXPANSION } from "../../model/workspace/graph-network-scene";
import { EMPTY_PERSON_EXPANSION } from "../../model/workspace/graph-person-scene";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import {
  isNetworkSelectionOnCanvas,
  toNetworkEmphasis,
  toNetworkSelectionIds,
} from "./graph-network-selection";

const GROUP_IDS = Array.from({ length: 14 }, (_, offset) => `g${pad(offset + 1)}`);

const BUCKET = {
  first: "cluster:group:g01",
  hidden: "cluster:group:g13",
  second: "cluster:group:g02",
  third: "cluster:group:g03",
} as const;

const LINK = {
  firstHidden: "aggregate:cluster:group:g01:cluster:group:g13",
  firstSecond: "aggregate:cluster:group:g01:cluster:group:g02",
  firstThird: "aggregate:cluster:group:g01:cluster:group:g03",
} as const;

const OVERVIEW = overviewOf(
  makeRelationshipGraph({
    clusters: GROUP_IDS.map(toGroupCluster),
    edges: [
      relation("g01-1", "g02-1"),
      relation("g01-1", "g03-1"),
      relation("g02-1", "g04-1"),
      relation("g01-1", "g13-1"),
    ],
    nodes: GROUP_IDS.map((id) => makeRelationshipGraphNode({ clusterId: id, id: `${id}-1` })),
  }),
);

describe("isNetworkSelectionOnCanvas", () => {
  it.each<{ isOnCanvas: boolean; label: string; selection: NonNullable<GraphSceneSelection> }>([
    { isOnCanvas: true, label: "a group shown on the map", selection: group(BUCKET.second) },
    { isOnCanvas: false, label: "a group past the twelve shown", selection: group(BUCKET.hidden) },
    {
      isOnCanvas: true,
      label: "a link between two shown groups",
      selection: { id: LINK.firstSecond, kind: "aggregate" },
    },
    {
      isOnCanvas: false,
      label: "a link to a group past the twelve shown",
      selection: { id: LINK.firstHidden, kind: "aggregate" },
    },
  ])("tells whether $label is on the canvas", ({ isOnCanvas, selection }) => {
    expect(isNetworkSelectionOnCanvas({ ...OVERVIEW, selection })).toBe(isOnCanvas);
  });
});

describe("toNetworkSelectionIds", () => {
  it.each<{ bucketId: string; ids: string[]; label: string }>([
    { bucketId: BUCKET.second, ids: [BUCKET.second], label: "a group shown on the map" },
    { bucketId: BUCKET.hidden, ids: [], label: "a group past the twelve shown" },
  ])("centres on $label only while it is on the canvas", ({ bucketId, ids }) => {
    const selection = group(bucketId);
    const sceneValue = sceneValueOf(selection);
    const aggregates = aggregatesOf();

    expect(toNetworkSelectionIds({ aggregates, sceneValue, selection })).toEqual(ids);
  });
});

describe("toNetworkEmphasis", () => {
  it("emphasises a group, the shown groups linked to it and their links", () => {
    const emphasis = toNetworkEmphasis({
      aggregates: aggregatesOf(),
      ...OVERVIEW,
      selection: group(BUCKET.first),
    });

    expect(emphasis).toEqual({
      characterIds: new Set([BUCKET.first, BUCKET.second, BUCKET.third]),
      connectionIds: new Set([LINK.firstSecond, LINK.firstThird]),
    });
  });

  it("emphasises nothing for a group past the twelve shown", () => {
    const emphasis = toNetworkEmphasis({
      aggregates: aggregatesOf(),
      ...OVERVIEW,
      selection: group(BUCKET.hidden),
    });

    expect(emphasis).toBeNull();
  });
});

function aggregatesOf() {
  return new Map(OVERVIEW.presentation.aggregates.map((link) => [link.id, link]));
}

function group(id: string): NonNullable<GraphSceneSelection> {
  return { id, kind: "group", tab: "overview" };
}

function overviewOf(graph: CharacterGraphView) {
  const presentation = buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    network: EMPTY_NETWORK_EXPANSION,
    networkFocus: null,
    params: loadGraphWorkspaceParams(new URLSearchParams({ view: "network" })),
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
  if (presentation === null || presentation.network === null) {
    throw new Error("no network presentation");
  }
  return { presentation, scene: presentation.network.scene };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function relation(source: string, target: string) {
  return makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target });
}

function sceneValueOf(selection: GraphSceneSelection): GraphSceneValue {
  const { presentation } = OVERVIEW;
  return {
    characters: presentation.characters,
    clusters: presentation.clusters,
    connections: new Map(presentation.connections.map((connection) => [connection.id, connection])),
    onAggregateOpen: vi.fn(),
    onBranchToggle: vi.fn(),
    onCharacterOpen: vi.fn(),
    onClusterOpen: vi.fn(),
    onConnectionOpen: vi.fn(),
    selection,
  };
}

function toGroupCluster(id: string): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size: 1 };
}
