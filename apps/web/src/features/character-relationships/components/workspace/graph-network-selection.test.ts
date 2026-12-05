import type { CharacterGraphClusterView, CharacterGraphView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkHighlightTarget } from "./graph-network-selection";
import type { GraphSceneSelection } from "./graph-scene-context";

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
  toNetworkProjection,
  toNetworkSelectionView,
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

const THREE_GROUPS = {
  bucket: {
    first: "cluster:group:ga",
    second: "cluster:group:gb",
    third: "cluster:group:gc",
    ungrouped: "cluster:group:none",
  },
  groupLink: {
    firstSecond: "aggregate:cluster:group:ga:cluster:group:gb",
    secondThird: "aggregate:cluster:group:gb:cluster:group:gc",
  },
  memberLink: {
    firstToSecond: "aggregate:a1:cluster:group:gb",
    firstToThird: "aggregate:a1:cluster:group:gc",
    secondToSecond: "aggregate:a2:cluster:group:gb",
    thirdToUngrouped: "aggregate:a3:cluster:group:none",
  },
  pair: {
    crossGroup: "pair:a2:b1",
    internal: "pair:a1:a2",
  },
} as const;

const THREE_GROUPS_GRAPH = makeRelationshipGraph({
  clusters: ["ga", "gb", "gc"].map(toGroupCluster),
  edges: [
    relation("a1", "a2"),
    relation("a1", "b1"),
    makeRelationshipGraphEdge({
      directionality: "symmetric",
      id: "edge:a1:b1:sibling",
      source: "a1",
      target: "b1",
      type: "sibling_of",
    }),
    relation("a1", "b2"),
    relation("b2", "a1"),
    relation("a2", "b1"),
    relation("a1", "c1"),
    relation("a3", "u1"),
    relation("b2", "c1"),
  ],
  nodes: [
    ...["a1", "a2", "a3"].map((id) => makeRelationshipGraphNode({ clusterId: "ga", id })),
    ...["b1", "b2"].map((id) => makeRelationshipGraphNode({ clusterId: "gb", id })),
    makeRelationshipGraphNode({ clusterId: "gc", id: "c1" }),
    makeRelationshipGraphNode({ id: "u1" }),
  ],
});

const THREE_GROUPS_OVERVIEW = networkOf({ graph: THREE_GROUPS_GRAPH, networkFocus: null });

const FIRST_OF_THREE_FOCUS = networkOf({ graph: THREE_GROUPS_GRAPH, networkFocus: "ga" });

const FIRST_GROUP_LINK_PROJECTION = {
  edgeIds: new Set([THREE_GROUPS.memberLink.firstToSecond, THREE_GROUPS.memberLink.secondToSecond]),
  nodeIds: new Set(["a1", "a2", THREE_GROUPS.bucket.second]),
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

  it("keeps a group link of the open group off the canvas while member links draw it", () => {
    const selection: NonNullable<GraphSceneSelection> = {
      id: THREE_GROUPS.groupLink.firstSecond,
      kind: "aggregate",
    };

    expect(isNetworkSelectionOnCanvas({ ...FIRST_OF_THREE_FOCUS, selection })).toBe(false);
  });
});

describe("toNetworkSelectionView", () => {
  it("emphasises a hovered link without centring on it or selecting its edges", () => {
    const view = viewOf({
      hover: { id: LINK.secondFourth, kind: "aggregate" },
      selection: null,
    });

    expect(view.emphasis).toEqual(EMPHASIS.fourth);
    expect(view.focusIds).toEqual([]);
    expect(view.selectedEdgeIds).toEqual(new Set());
  });

  it("centres a selected character on itself without selecting the edges it draws", () => {
    const view = viewOf({
      hover: null,
      network: FIRST_GROUP_FOCUS,
      selection: { id: FIRST_MEMBER, kind: "character" },
    });

    expect(view.focusIds).toEqual([FIRST_MEMBER]);
    expect(view.selectedEdgeIds).toEqual(new Set());
  });

  describe("emphasis", () => {
    it("emphasises a selected group, the groups linked to it and their links", () => {
      const { emphasis } = viewOf({ hover: null, selection: group(BUCKET.first) });

      expect(emphasis).toEqual(EMPHASIS.first);
    });

    it("keeps the selected group emphasised while another group is hovered", () => {
      const { emphasis } = viewOf({
        hover: { id: BUCKET.fourth, kind: "group" },
        selection: group(BUCKET.first),
      });

      expect(emphasis).toEqual(EMPHASIS.first);
    });

    it("emphasises a hovered group, the groups linked to it and their links", () => {
      const { emphasis } = viewOf({
        hover: { id: BUCKET.second, kind: "group" },
        selection: null,
      });

      expect(emphasis).toEqual({
        characterIds: new Set([BUCKET.first, BUCKET.fourth, BUCKET.second]),
        connectionIds: new Set([LINK.firstSecond, LINK.secondFourth]),
      });
    });

    it("emphasises a hovered link and the groups at both its ends", () => {
      const { emphasis } = viewOf({
        hover: { id: LINK.secondFourth, kind: "aggregate" },
        selection: null,
      });

      expect(emphasis).toEqual(EMPHASIS.fourth);
    });

    it("emphasises the hovered group while the selection is off the canvas", () => {
      const { emphasis } = viewOf({
        hover: { id: BUCKET.fourth, kind: "group" },
        selection: { id: FIRST_MEMBER, kind: "character" },
      });

      expect(emphasis).toEqual(EMPHASIS.fourth);
    });

    it("emphasises nothing for a selection off the canvas without a hover", () => {
      const { emphasis } = viewOf({
        hover: null,
        selection: { id: FIRST_MEMBER, kind: "character" },
      });

      expect(emphasis).toBeNull();
    });

    it("emphasises nothing without a selection or a hover", () => {
      expect(viewOf({ hover: null, selection: null }).emphasis).toBeNull();
    });

    it("emphasises a hovered character of the open group and the outside groups it links to", () => {
      const { emphasis } = viewOf({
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
      const { emphasis } = viewOf({
        hover: { id: FIRST_MEMBER, kind: "character" },
        network: FIRST_GROUP_FOCUS,
        selection: { id: FIRST_MEMBER_LINK.third, kind: "aggregate" },
      });

      expect(emphasis).toEqual({
        characterIds: new Set([BUCKET.third, FIRST_MEMBER]),
        connectionIds: new Set([FIRST_MEMBER_LINK.third]),
      });
    });

    it("keeps a selected group link of the open group emphasised over a hovered member", () => {
      const { emphasis } = viewOf({
        hover: { id: "a3", kind: "character" },
        network: FIRST_OF_THREE_FOCUS,
        selection: { id: THREE_GROUPS.groupLink.firstSecond, kind: "aggregate" },
      });

      expect(emphasis).toEqual({
        characterIds: new Set(["a1", "a2", THREE_GROUPS.bucket.second]),
        connectionIds: new Set([
          THREE_GROUPS.memberLink.firstToSecond,
          THREE_GROUPS.memberLink.secondToSecond,
        ]),
      });
    });

    it("emphasises a hovered member of the open group when nothing is selected", () => {
      const { emphasis } = viewOf({
        hover: { id: "a3", kind: "character" },
        network: FIRST_OF_THREE_FOCUS,
        selection: null,
      });

      expect(emphasis).toEqual({
        characterIds: new Set(["a3", THREE_GROUPS.bucket.ungrouped]),
        connectionIds: new Set([THREE_GROUPS.memberLink.thirdToUngrouped]),
      });
    });

    it("emphasises the hovered member while the selected link draws nothing in the group", () => {
      const { emphasis } = viewOf({
        hover: { id: "a3", kind: "character" },
        network: FIRST_OF_THREE_FOCUS,
        selection: { id: THREE_GROUPS.groupLink.secondThird, kind: "aggregate" },
      });

      expect(emphasis).toEqual({
        characterIds: new Set(["a3", THREE_GROUPS.bucket.ungrouped]),
        connectionIds: new Set([THREE_GROUPS.memberLink.thirdToUngrouped]),
      });
    });
  });

  describe("focusIds", () => {
    it.each<{ ids: string[]; label: string; selection: NonNullable<GraphSceneSelection> }>([
      { ids: [BUCKET.second], label: "a group shown on the map", selection: group(BUCKET.second) },
      {
        ids: [],
        label: "a character the overview does not draw",
        selection: { id: FIRST_MEMBER, kind: "character" },
      },
    ])("centres on $label only while it is on the canvas", ({ ids, selection }) => {
      expect(viewOf({ hover: null, selection }).focusIds).toEqual(ids);
    });

    it.each<{ ids: string[]; label: string; selection: NonNullable<GraphSceneSelection> }>([
      {
        ids: ["a1", "a2", THREE_GROUPS.bucket.second],
        label: "a group link of the open group",
        selection: { id: THREE_GROUPS.groupLink.firstSecond, kind: "aggregate" },
      },
      {
        ids: ["a1", "a2"],
        label: "a pair inside the open group",
        selection: { id: THREE_GROUPS.pair.internal, kind: "connection" },
      },
      {
        ids: ["a1"],
        label: "a member of the open group",
        selection: { id: "a1", kind: "character" },
      },
      {
        ids: [],
        label: "a link between two groups outside the open one",
        selection: { id: THREE_GROUPS.groupLink.secondThird, kind: "aggregate" },
      },
    ])("centres on what $label draws", ({ ids, selection }) => {
      const { focusIds } = viewOf({ hover: null, network: FIRST_OF_THREE_FOCUS, selection });

      expect([...focusIds].sort()).toEqual(ids);
    });
  });

  describe("selectedEdgeIds", () => {
    it.each<{ edgeIds: string[]; label: string; selection: NonNullable<GraphSceneSelection> }>([
      {
        edgeIds: [THREE_GROUPS.memberLink.firstToSecond, THREE_GROUPS.memberLink.secondToSecond],
        label: "a group link of the open group",
        selection: { id: THREE_GROUPS.groupLink.firstSecond, kind: "aggregate" },
      },
      {
        edgeIds: [THREE_GROUPS.memberLink.secondToSecond],
        label: "a pair with an outside group",
        selection: { id: THREE_GROUPS.pair.crossGroup, kind: "connection" },
      },
      {
        edgeIds: [],
        label: "a link between two groups outside the open one",
        selection: { id: THREE_GROUPS.groupLink.secondThird, kind: "aggregate" },
      },
      {
        edgeIds: [],
        label: "a member of the open group",
        selection: { id: "a1", kind: "character" },
      },
      { edgeIds: [], label: "an outside group", selection: group(THREE_GROUPS.bucket.second) },
    ])("marks the edges drawn for $label as selected", ({ edgeIds, selection }) => {
      const { selectedEdgeIds } = viewOf({
        hover: null,
        network: FIRST_OF_THREE_FOCUS,
        selection,
      });

      expect(selectedEdgeIds).toEqual(new Set(edgeIds));
    });
  });
});

describe("toNetworkProjection", () => {
  it("draws a group link of the open group through the member links that carry its pairs", () => {
    const projection = projectionOf({ id: THREE_GROUPS.groupLink.firstSecond, kind: "aggregate" });

    expect(projection).toEqual(FIRST_GROUP_LINK_PROJECTION);
  });

  it("draws a group link of the overview as itself and its two groups", () => {
    const projection = projectionOf(
      { id: THREE_GROUPS.groupLink.firstSecond, kind: "aggregate" },
      THREE_GROUPS_OVERVIEW,
    );

    expect(projection).toEqual({
      edgeIds: new Set([THREE_GROUPS.groupLink.firstSecond]),
      nodeIds: new Set([THREE_GROUPS.bucket.first, THREE_GROUPS.bucket.second]),
    });
  });

  it.each<{ edgeId: string; label: string; nodeIds: string[]; target: NetworkHighlightTarget }>([
    {
      edgeId: THREE_GROUPS.memberLink.firstToThird,
      label: "a member link to an outside group",
      nodeIds: ["a1", THREE_GROUPS.bucket.third],
      target: { id: THREE_GROUPS.memberLink.firstToThird, kind: "aggregate" },
    },
    {
      edgeId: THREE_GROUPS.pair.internal,
      label: "a pair inside the open group",
      nodeIds: ["a1", "a2"],
      target: { id: THREE_GROUPS.pair.internal, kind: "connection" },
    },
  ])("draws $label as itself and its two ends", ({ edgeId, nodeIds, target }) => {
    expect(projectionOf(target)).toEqual({ edgeIds: new Set([edgeId]), nodeIds: new Set(nodeIds) });
  });

  it("draws a pair with an outside group through the member link that carries it", () => {
    const projection = projectionOf({ id: THREE_GROUPS.pair.crossGroup, kind: "connection" });

    expect(projection).toEqual({
      edgeIds: new Set([THREE_GROUPS.memberLink.secondToSecond]),
      nodeIds: new Set(["a2", THREE_GROUPS.bucket.second]),
    });
  });

  it("draws a member with its pairs inside the group and its links to outside groups", () => {
    const projection = projectionOf({ id: "a1", kind: "character" });

    expect(projection).toEqual({
      edgeIds: new Set([
        THREE_GROUPS.memberLink.firstToSecond,
        THREE_GROUPS.memberLink.firstToThird,
        THREE_GROUPS.pair.internal,
      ]),
      nodeIds: new Set(["a1", "a2", THREE_GROUPS.bucket.second, THREE_GROUPS.bucket.third]),
    });
  });

  it("draws an outside group with the member links that reach it", () => {
    const projection = projectionOf(group(THREE_GROUPS.bucket.second));

    expect(projection).toEqual(FIRST_GROUP_LINK_PROJECTION);
  });

  it.each<{
    label: string;
    network: ReturnType<typeof networkOf>;
    target: NetworkHighlightTarget;
  }>([
    {
      label: "a link between two groups outside the open one",
      network: FIRST_OF_THREE_FOCUS,
      target: { id: THREE_GROUPS.groupLink.secondThird, kind: "aggregate" },
    },
    {
      label: "a character of an outside group",
      network: FIRST_OF_THREE_FOCUS,
      target: { id: "b1", kind: "character" },
    },
    {
      label: "a pair the group filter removed",
      network: networkOf({
        graph: THREE_GROUPS_GRAPH,
        groupFilter: ["ga", "gc"],
        networkFocus: "ga",
      }),
      target: { id: THREE_GROUPS.pair.crossGroup, kind: "connection" },
    },
  ])("draws nothing for $label", ({ network, target }) => {
    expect(projectionOf(target, network)).toBeNull();
  });
});

function group(id: string): NonNullable<GraphSceneSelection> {
  return { id, kind: "group", tab: "members" };
}

function networkOf({
  graph,
  groupFilter = [],
  networkFocus,
}: {
  graph: CharacterGraphView;
  groupFilter?: readonly string[];
  networkFocus: Nullable<string>;
}) {
  const presentation = buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    networkFocus,
    networkGroups: "unknown",
    params: loadGraphWorkspaceParams(
      new URLSearchParams({
        view: "network",
        ...(groupFilter.length === 0 ? {} : { networkGroups: groupFilter.join(",") }),
      }),
    ),
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
  if (presentation === null || presentation.network === null) {
    throw new Error("no network presentation");
  }
  const { index, scene } = presentation.network;
  return { index, presentation, scene };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function projectionOf(target: NetworkHighlightTarget, network = FIRST_OF_THREE_FOCUS) {
  return toNetworkProjection({ ...network, target });
}

function relation(source: string, target: string) {
  return makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target });
}

function toGroupCluster(id: string): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size: 1 };
}

function viewOf({
  hover,
  network = OVERVIEW,
  selection,
}: {
  hover: Nullable<NetworkHighlightTarget>;
  network?: ReturnType<typeof networkOf>;
  selection: GraphSceneSelection;
}) {
  return toNetworkSelectionView({ hover, ...network, selection });
}
