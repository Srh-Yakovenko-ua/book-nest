import type {
  CharacterGraphClusterView,
  CharacterGraphEdgeView,
  CharacterGraphView,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkAggregateLink, NetworkIndex } from "./graph-network-index";
import type { NetworkScene } from "./graph-network-scene";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { buildNetworkIndex } from "./graph-network-index";
import { buildNetworkScene, hasMaskedNetworkLinkDetails } from "./graph-network-scene";

type FocusScene = Extract<NetworkScene, { kind: "focus" }>;

type OverviewScene = Extract<NetworkScene, { kind: "overview" }>;

const BUCKET = {
  hub: "cluster:group:hub",
  north: "cluster:group:north",
} as const;

const MANY_GROUPS = groupedGraph({
  edges: [relation("g01-01", "g02-01"), relation("g01-01", "g13-01")],
  memberIds: numbered("g", 1, 14).flatMap((groupId) => [`${groupId}-01`, `${groupId}-02`]),
  ungroupedIds: ["loner"],
});

const HUB = groupedGraph({
  edges: numbered("n", 1, 12).map((groupId) => relation("hub-07", `${groupId}-01`)),
  memberIds: [...numbered("hub-", 1, 14), ...numbered("n", 1, 12).map((id) => `${id}-01`)],
});

const MEMBER_LINKS = groupedGraph({
  edges: [
    relation("north-01", "south-01"),
    relation("south-01", "north-01"),
    relation("north-01", "south-02"),
    relation("north-02", "south-01"),
    relation("north-02", "loner"),
  ],
  memberIds: ["north-01", "north-02", "south-01", "south-02"],
  ungroupedIds: ["loner"],
});

const RANKED_NEIGHBOURS = groupedGraph({
  edges: [
    relation("north-01", "west-01"),
    relation("north-02", "west-01"),
    relation("north-01", "east-01"),
    relation("north-02", "east-02"),
    relation("north-01", "loner-1"),
    relation("north-02", "loner-2"),
    relation("north-03", "loner-3"),
    relation("north-03", "south-01"),
  ],
  memberIds: [...numbered("north-", 1, 3), "east-01", "east-02", "south-01", "west-01"],
  ungroupedIds: ["loner-1", "loner-2", "loner-3"],
});

describe("buildNetworkScene overview", () => {
  it("shows every group, the unlinked and the ungrouped ones included", () => {
    const scene = overviewOf(MANY_GROUPS);

    expect(scene.buckets.map((bucket) => bucket.id)).toEqual([
      ...numbered("cluster:group:g", 1, 14),
      "cluster:group:none",
    ]);
  });

  it("links the groups that have pairs between them", () => {
    const scene = overviewOf(MANY_GROUPS);

    expect(scene.links.map(({ id, pairCount }) => ({ id, pairCount }))).toEqual([
      { id: "aggregate:cluster:group:g01:cluster:group:g02", pairCount: 1 },
      { id: "aggregate:cluster:group:g01:cluster:group:g13", pairCount: 1 },
    ]);
  });

  it("shows the overview when the focused group is not on the map", () => {
    const scene = buildNetworkScene({
      focusBucketId: "cluster:group:missing",
      index: indexOf(MANY_GROUPS),
    });

    expect(scene.kind === "overview" ? scene.buckets.length : null).toBe(15);
  });
});

describe("buildNetworkScene focus", () => {
  it("shows every member of a focused group of fourteen", () => {
    const scene = focusOf({ bucketId: BUCKET.hub, graph: HUB });

    expect(scene.memberIds).toEqual([
      "hub-07",
      ...numbered("hub-", 1, 6),
      ...numbered("hub-", 8, 14),
    ]);
  });

  it("shows every one of twelve neighbour groups", () => {
    const scene = focusOf({ bucketId: BUCKET.hub, graph: HUB });

    expect(scene.neighbors.map((bucket) => bucket.id)).toEqual(numbered("cluster:group:n", 1, 12));
  });

  it("links each member to each outside group with only that member's pairs", () => {
    const scene = focusOf({ bucketId: BUCKET.north, graph: MEMBER_LINKS });

    expect(scene.links).toEqual([
      {
        connectionIds: ["pair:loner:north-02"],
        edgeCount: 1,
        id: "aggregate:cluster:group:none:north-02",
        pairCount: 1,
        sourceId: "cluster:group:none",
        targetId: "north-02",
      },
      {
        connectionIds: ["pair:north-01:south-01", "pair:north-01:south-02"],
        edgeCount: 3,
        id: "aggregate:cluster:group:south:north-01",
        pairCount: 2,
        sourceId: "cluster:group:south",
        targetId: "north-01",
      },
      {
        connectionIds: ["pair:north-02:south-01"],
        edgeCount: 1,
        id: "aggregate:cluster:group:south:north-02",
        pairCount: 1,
        sourceId: "cluster:group:south",
        targetId: "north-02",
      },
    ]);
  });

  it("draws no pair between two members who share only an outside partner", () => {
    const scene = focusOf({
      bucketId: BUCKET.north,
      graph: groupedGraph({
        edges: [relation("north-01", "south-01"), relation("north-02", "south-01")],
        memberIds: ["north-01", "north-02", "south-01"],
      }),
    });

    expect({
      connectionIds: scene.connections.map((connection) => connection.id),
      linkIds: scene.links.map((link) => link.id),
    }).toEqual({
      connectionIds: [],
      linkIds: ["aggregate:cluster:group:south:north-01", "aggregate:cluster:group:south:north-02"],
    });
  });

  it("keeps the pairs between members, with every relation record of each", () => {
    const scene = focusOf({
      bucketId: BUCKET.north,
      graph: groupedGraph({
        edges: [
          relation("north-01", "north-02"),
          relation("north-02", "north-01"),
          relation("north-01", "south-01"),
        ],
        memberIds: ["north-01", "north-02", "south-01"],
      }),
    });

    expect(scene.connections.map(({ edgeIds, id }) => ({ edgeIds, id }))).toEqual([
      {
        edgeIds: ["edge:north-01:north-02", "edge:north-02:north-01"],
        id: "pair:north-01:north-02",
      },
    ]);
  });

  it("ranks the neighbour groups by pairs, then by id, the ungrouped one included", () => {
    const scene = focusOf({ bucketId: BUCKET.north, graph: RANKED_NEIGHBOURS });

    expect(scene.neighbors.map((bucket) => bucket.id)).toEqual([
      "cluster:group:none",
      "cluster:group:east",
      "cluster:group:west",
      "cluster:group:south",
    ]);
  });
});

describe("hasMaskedNetworkLinkDetails", () => {
  it.each<{ label: string; masked: Partial<CharacterGraphEdgeView> }>([
    { label: "a hidden type", masked: { type: null, typeHidden: true } },
    { label: "a hidden category", masked: { category: null } },
  ])("reports masked details when one relation of the link has $label", ({ masked }) => {
    const index = indexOf(
      groupedGraph({
        edges: [
          relation("north-01", "south-01"),
          relation("north-01", "south-02", { category: "social", type: "friend_of" }),
          relation("south-02", "north-02", masked),
        ],
        memberIds: ["north-01", "north-02", "south-01", "south-02"],
      }),
    );

    expect(hasMaskedNetworkLinkDetails({ index, link: onlyLinkOf(index) })).toBe(true);
  });

  it("reports no masked details when every relation of the link is visible", () => {
    const index = indexOf(
      groupedGraph({
        edges: [
          relation("north-01", "south-01"),
          relation("north-01", "south-02", { category: "social", type: "friend_of" }),
          relation("south-02", "north-02"),
        ],
        memberIds: ["north-01", "north-02", "south-01", "south-02"],
      }),
    );

    expect(hasMaskedNetworkLinkDetails({ index, link: onlyLinkOf(index) })).toBe(false);
  });
});

function focusOf({ bucketId, graph }: { bucketId: string; graph: CharacterGraphView }): FocusScene {
  const scene = buildNetworkScene({ focusBucketId: bucketId, index: indexOf(graph) });
  if (scene.kind !== "focus") throw new Error(`no focus scene for ${bucketId}`);
  return scene;
}

function groupedGraph({
  edges,
  memberIds,
  ungroupedIds = [],
}: {
  edges: CharacterGraphEdgeView[];
  memberIds: readonly string[];
  ungroupedIds?: readonly string[];
}): CharacterGraphView {
  const groupIds = [...new Set(memberIds.map(groupOf))];
  return makeRelationshipGraph({
    clusters: groupIds.map((id): CharacterGraphClusterView => ({
      groupType: "family",
      id,
      kind: "group",
      name: id,
      size: 1,
    })),
    edges,
    nodes: [
      ...memberIds.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
      ...ungroupedIds.map((id) => makeRelationshipGraphNode({ clusterId: null, id })),
    ],
  });
}

function groupOf(memberId: string): string {
  return memberId.slice(0, memberId.lastIndexOf("-"));
}

function indexOf(graph: CharacterGraphView): NetworkIndex {
  return buildNetworkIndex({ graph });
}

function numbered(prefix: string, first: number, last: number): string[] {
  return Array.from(
    { length: last - first + 1 },
    (_, offset) => `${prefix}${String(first + offset).padStart(2, "0")}`,
  );
}

function onlyLinkOf(index: NetworkIndex): NetworkAggregateLink {
  const [link] = index.bucketLinks;
  if (link === undefined || index.bucketLinks.length > 1) throw new Error("expected one link");
  return link;
}

function overviewOf(graph: CharacterGraphView): OverviewScene {
  const scene = buildNetworkScene({ focusBucketId: null, index: indexOf(graph) });
  if (scene.kind !== "overview") throw new Error("no overview scene");
  return scene;
}

function relation(
  source: string,
  target: string,
  overrides: Partial<CharacterGraphEdgeView> = {},
): CharacterGraphEdgeView {
  const id = `edge:${source}:${target}`;

  return makeRelationshipGraphEdge({ id, source, target, ...overrides });
}
