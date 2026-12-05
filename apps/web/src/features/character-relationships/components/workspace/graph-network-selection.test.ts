import type { CharacterGraphClusterView, CharacterGraphView, Nullable } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { NetworkHighlightTarget } from "./graph-network-selection";
import type { GraphSceneSelection, GraphSceneValue } from "./graph-scene-context";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "../../model/workspace/graph-genealogy-scene";
import { EMPTY_PERSON_EXPANSION } from "../../model/workspace/graph-person-scene";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import {
  isNetworkSelectionOnCanvas,
  toNetworkEmphasis,
  toNetworkSelectionIds,
} from "./graph-network-selection";

const GROUP_IDS = Array.from({ length: 5 }, (_, offset) => `g${pad(offset + 1)}`);

const BUCKET = {
  first: "cluster:group:g01",
  fourth: "cluster:group:g04",
  second: "cluster:group:g02",
  third: "cluster:group:g03",
} as const;

const LINK = {
  firstSecond: "aggregate:cluster:group:g01:cluster:group:g02",
  firstThird: "aggregate:cluster:group:g01:cluster:group:g03",
  secondFourth: "aggregate:cluster:group:g02:cluster:group:g04",
} as const;

const FIRST_MEMBER = "g01-1";

const FIRST_MEMBER_LINK = {
  second: "aggregate:cluster:group:g02:g01-1",
  third: "aggregate:cluster:group:g03:g01-1",
} as const;

const GRAPH = makeRelationshipGraph({
  clusters: GROUP_IDS.map(toGroupCluster),
  edges: [relation("g01-1", "g02-1"), relation("g01-1", "g03-1"), relation("g02-1", "g04-1")],
  nodes: GROUP_IDS.map((id) => makeRelationshipGraphNode({ clusterId: id, id: `${id}-1` })),
});

const OVERVIEW = networkOf({ graph: GRAPH, networkFocus: null });

const FIRST_GROUP_FOCUS = networkOf({ graph: GRAPH, networkFocus: "g01" });

const EMPHASIS = {
  first: {
    characterIds: new Set([BUCKET.first, BUCKET.second, BUCKET.third]),
    connectionIds: new Set([LINK.firstSecond, LINK.firstThird]),
  },
  fourth: {
    characterIds: new Set([BUCKET.fourth, BUCKET.second]),
    connectionIds: new Set([LINK.secondFourth]),
  },
};

describe("isNetworkSelectionOnCanvas", () => {
  it.each<{ isOnCanvas: boolean; label: string; selection: NonNullable<GraphSceneSelection> }>([
    { isOnCanvas: true, label: "a group shown on the map", selection: group(BUCKET.second) },
    {
      isOnCanvas: true,
      label: "a link between two shown groups",
      selection: { id: LINK.firstSecond, kind: "aggregate" },
    },
    {
      isOnCanvas: false,
      label: "a character the overview does not draw",
      selection: { id: FIRST_MEMBER, kind: "character" },
    },
  ])("tells whether $label is on the canvas", ({ isOnCanvas, selection }) => {
    expect(isNetworkSelectionOnCanvas({ ...OVERVIEW, selection })).toBe(isOnCanvas);
  });
});

describe("toNetworkSelectionIds", () => {
  it.each<{ ids: string[]; label: string; selection: NonNullable<GraphSceneSelection> }>([
    { ids: [BUCKET.second], label: "a group shown on the map", selection: group(BUCKET.second) },
    {
      ids: [],
      label: "a character the overview does not draw",
      selection: { id: FIRST_MEMBER, kind: "character" },
    },
  ])("centres on $label only while it is on the canvas", ({ ids, selection }) => {
    const sceneValue = sceneValueOf(selection);
    const aggregates = aggregatesOf();

    expect(toNetworkSelectionIds({ aggregates, sceneValue, selection })).toEqual(ids);
  });
});

describe("toNetworkEmphasis", () => {
  it("emphasises a selected group, the groups linked to it and their links", () => {
    const emphasis = emphasisOf({ hover: null, selection: group(BUCKET.first) });

    expect(emphasis).toEqual(EMPHASIS.first);
  });

  it("keeps the selected group emphasised while another group is hovered", () => {
    const emphasis = emphasisOf({
      hover: { id: BUCKET.fourth, kind: "group" },
      selection: group(BUCKET.first),
    });

    expect(emphasis).toEqual(EMPHASIS.first);
  });

  it("emphasises a hovered group, the groups linked to it and their links", () => {
    const emphasis = emphasisOf({ hover: { id: BUCKET.second, kind: "group" }, selection: null });

    expect(emphasis).toEqual({
      characterIds: new Set([BUCKET.first, BUCKET.fourth, BUCKET.second]),
      connectionIds: new Set([LINK.firstSecond, LINK.secondFourth]),
    });
  });

  it("emphasises a hovered link and the groups at both its ends", () => {
    const emphasis = emphasisOf({
      hover: { id: LINK.secondFourth, kind: "aggregate" },
      selection: null,
    });

    expect(emphasis).toEqual(EMPHASIS.fourth);
  });

  it("emphasises the hovered group while the selection is off the canvas", () => {
    const emphasis = emphasisOf({
      hover: { id: BUCKET.fourth, kind: "group" },
      selection: { id: FIRST_MEMBER, kind: "character" },
    });

    expect(emphasis).toEqual(EMPHASIS.fourth);
  });

  it("emphasises nothing for a selection off the canvas without a hover", () => {
    const emphasis = emphasisOf({
      hover: null,
      selection: { id: FIRST_MEMBER, kind: "character" },
    });

    expect(emphasis).toBeNull();
  });

  it("emphasises nothing without a selection or a hover", () => {
    expect(emphasisOf({ hover: null, selection: null })).toBeNull();
  });

  it("emphasises a hovered character of the open group and the outside groups it links to", () => {
    const emphasis = emphasisOf({
      hover: { id: FIRST_MEMBER, kind: "character" },
      network: FIRST_GROUP_FOCUS,
      selection: null,
    });

    expect(emphasis).toEqual({
      characterIds: new Set([BUCKET.second, BUCKET.third, FIRST_MEMBER]),
      connectionIds: new Set([FIRST_MEMBER_LINK.second, FIRST_MEMBER_LINK.third]),
    });
  });

  it("keeps a selected outside link emphasised while a member of the open group is hovered", () => {
    const emphasis = emphasisOf({
      hover: { id: FIRST_MEMBER, kind: "character" },
      network: FIRST_GROUP_FOCUS,
      selection: { id: FIRST_MEMBER_LINK.third, kind: "aggregate" },
    });

    expect(emphasis).toEqual({
      characterIds: new Set([BUCKET.third, FIRST_MEMBER]),
      connectionIds: new Set([FIRST_MEMBER_LINK.third]),
    });
  });
});

function aggregatesOf({ presentation }: ReturnType<typeof networkOf> = OVERVIEW) {
  return new Map(presentation.aggregates.map((link) => [link.id, link]));
}

function emphasisOf({
  hover,
  network = OVERVIEW,
  selection,
}: {
  hover: Nullable<NetworkHighlightTarget>;
  network?: ReturnType<typeof networkOf>;
  selection: GraphSceneSelection;
}) {
  return toNetworkEmphasis({ aggregates: aggregatesOf(network), hover, ...network, selection });
}

function group(id: string): NonNullable<GraphSceneSelection> {
  return { id, kind: "group", tab: "members" };
}

function networkOf({
  graph,
  networkFocus,
}: {
  graph: CharacterGraphView;
  networkFocus: Nullable<string>;
}) {
  const presentation = buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    networkFocus,
    networkGroups: "unknown",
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
