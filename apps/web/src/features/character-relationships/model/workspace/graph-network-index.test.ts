import type {
  CharacterGraphClusterView,
  CharacterGraphEdgeView,
  CharacterGraphNodeView,
  CharacterGraphView,
  Nullable,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { buildNetworkIndex, toNetworkBucketId, toNetworkGroupKeyOf } from "./graph-network-index";

const IMPORTANCE_CLUSTER: CharacterGraphClusterView = {
  id: "importance-major",
  importance: "major",
  kind: "importance",
  size: 1,
};

const SHOUTING_GROUP = "F2F2F2F2-0000-4000-8000-00000000000A";

const MIXED_CASE = makeRelationshipGraph({
  clusters: [group(SHOUTING_GROUP)],
  edges: [relation("AB-1", "AB-2")],
  nodes: [
    character("AB-1", { clusterId: SHOUTING_GROUP, importance: "central" }),
    character("AB-2", { importance: "not_specified" }),
    character("CD-1", { importance: null }),
  ],
});

const TWO_GROUPS = makeRelationshipGraph({
  clusters: [group("north"), group("south")],
  edges: [
    relation("north-01", "south-01"),
    relation("south-01", "north-01"),
    relation("north-02", "south-02"),
    relation("north-01", "north-02"),
  ],
  nodes: [
    character("north-01", { clusterId: "north" }),
    character("north-02", { clusterId: "north" }),
    character("south-01", { clusterId: "south" }),
    character("south-02", { clusterId: "south" }),
  ],
});

const MIXED_GROUPS = makeRelationshipGraph({
  clusters: [group("north"), group("south")],
  edges: [
    relation("north-01", "south-01"),
    relation("north-01", "stray-01"),
    relation("north-01", "stray-02"),
    relation("stray-01", "stray-02"),
  ],
  nodes: [
    character("north-01", { clusterId: "north" }),
    character("north-02", { clusterId: "north" }),
    character("south-01", { clusterId: "south" }),
    character("stray-01", { clusterId: null }),
    character("stray-02", { clusterId: null }),
  ],
});

describe("buildNetworkIndex by group", () => {
  it("makes a bucket per named group and one for characters without a group", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north", "Kaer Morhen"), group("south", "Vengerberg"), IMPORTANCE_CLUSTER],
        edges: [],
        nodes: [
          character("north-01", { clusterId: "north" }),
          character("north-02", { clusterId: "north" }),
          character("south-01", { clusterId: "south" }),
          character("loner", { clusterId: null }),
          character("stray", { clusterId: IMPORTANCE_CLUSTER.id }),
        ],
      }),
    );

    expect(index.buckets).toEqual([
      {
        id: "cluster:group:none",
        key: "none",
        label: { kind: "ungrouped" },
        memberIds: ["loner", "stray"],
      },
      {
        id: "cluster:group:north",
        key: "north",
        label: { kind: "group", name: "Kaer Morhen" },
        memberIds: ["north-01", "north-02"],
      },
      {
        id: "cluster:group:south",
        key: "south",
        label: { kind: "group", name: "Vengerberg" },
        memberIds: ["south-01"],
      },
    ]);
  });

  it("lowercases the group id into the bucket key", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group(SHOUTING_GROUP)],
        edges: [],
        nodes: [character("north-01", { clusterId: SHOUTING_GROUP })],
      }),
    );

    expect({
      bucketId: index.bucketIdByNodeId.get("north-01"),
      keys: index.buckets.map((bucket) => bucket.key),
    }).toEqual({
      bucketId: "cluster:group:f2f2f2f2-0000-4000-8000-00000000000a",
      keys: ["f2f2f2f2-0000-4000-8000-00000000000a"],
    });
  });

  it("keeps every character in one ungrouped bucket when the graph has no named group", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [IMPORTANCE_CLUSTER],
        edges: [relation("ann", "bob"), relation("cid", "dan")],
        nodes: [
          character("ann", { clusterId: IMPORTANCE_CLUSTER.id }),
          character("bob"),
          character("cid"),
          character("dan"),
        ],
      }),
    );

    expect({ buckets: index.buckets, groups: index.totals.groups }).toEqual({
      buckets: [
        {
          id: "cluster:group:none",
          key: "none",
          label: { kind: "ungrouped" },
          memberIds: ["ann", "bob", "cid", "dan"],
        },
      ],
      groups: 0,
    });
  });

  it("puts every character of a mixed network into exactly one bucket", () => {
    const index = indexOf(MIXED_GROUPS);

    expect({
      bucketIdByNodeId: Object.fromEntries(index.bucketIdByNodeId),
      memberIds: index.buckets.flatMap((bucket) => bucket.memberIds).sort(),
    }).toEqual({
      bucketIdByNodeId: {
        "north-01": "cluster:group:north",
        "north-02": "cluster:group:north",
        "south-01": "cluster:group:south",
        "stray-01": "cluster:group:none",
        "stray-02": "cluster:group:none",
      },
      memberIds: ["north-01", "north-02", "south-01", "stray-01", "stray-02"],
    });
  });

  it("counts the real groups of a mixed network without the ungrouped bucket", () => {
    const index = indexOf(MIXED_GROUPS);

    expect({ buckets: index.buckets.length, groups: index.totals.groups }).toEqual({
      buckets: 3,
      groups: 2,
    });
  });

  it("keeps two groups that share a name but not an id apart", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("house-a", "Stark"), group("house-b", "Stark")],
        edges: [],
        nodes: [
          character("stark-a", { clusterId: "house-a" }),
          character("stark-b", { clusterId: "house-b" }),
        ],
      }),
    );

    expect({
      buckets: index.buckets.map(({ id, label, memberIds }) => ({ id, label, memberIds })),
      groups: index.totals.groups,
    }).toEqual({
      buckets: [
        {
          id: "cluster:group:house-a",
          label: { kind: "group", name: "Stark" },
          memberIds: ["stark-a"],
        },
        {
          id: "cluster:group:house-b",
          label: { kind: "group", name: "Stark" },
          memberIds: ["stark-b"],
        },
      ],
      groups: 2,
    });
  });

  it("counts a character the response lists twice once", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north")],
        edges: [],
        nodes: [
          character("north-01", { clusterId: "north" }),
          character("north-01", { clusterId: "north" }),
          character("north-02", { clusterId: "north" }),
        ],
      }),
    );

    expect({
      characters: index.totals.characters,
      memberIds: index.bucketById.get("cluster:group:north")?.memberIds,
    }).toEqual({ characters: 2, memberIds: ["north-01", "north-02"] });
  });
});

describe("buildNetworkIndex pairs", () => {
  it("counts several relations in both directions between two characters as one pair", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north"), group("south")],
        edges: [
          relation("north-01", "south-01"),
          relation("north-01", "south-01", { id: "edge:north-01:south-01:again" }),
          relation("south-01", "north-01"),
        ],
        nodes: [
          character("north-01", { clusterId: "north" }),
          character("south-01", { clusterId: "south" }),
        ],
      }),
    );

    expect({
      links: index.bucketLinks.map(({ edgeCount, pairCount }) => ({ edgeCount, pairCount })),
      totals: index.totals,
    }).toEqual({
      links: [{ edgeCount: 3, pairCount: 1 }],
      totals: { characters: 2, groups: 2, pairs: 1, relations: 3 },
    });
  });

  it("drops a relation whose other end is missing from the response", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north"), group("south")],
        edges: [
          relation("north-01", "north-02"),
          relation("north-01", "ghost"),
          relation("ghost", "south-01"),
        ],
        nodes: [
          character("north-01", { clusterId: "north" }),
          character("north-02", { clusterId: "north" }),
          character("south-01", { clusterId: "south" }),
        ],
      }),
    );

    expect({
      bucketLinks: index.bucketLinks,
      edgeIds: [...index.edgeById.keys()],
      hasGhost: index.bucketIdByNodeId.has("ghost"),
      totals: index.totals,
    }).toEqual({
      bucketLinks: [],
      edgeIds: ["edge:north-01:north-02"],
      hasGhost: false,
      totals: { characters: 3, groups: 2, pairs: 1, relations: 1 },
    });
  });
});

describe("buildNetworkIndex aggregates", () => {
  it("counts relation records and character pairs of a group link separately", () => {
    expect(indexOf(TWO_GROUPS).bucketLinks).toEqual([
      {
        connectionIds: ["pair:north-01:south-01", "pair:north-02:south-02"],
        edgeCount: 3,
        id: "aggregate:cluster:group:north:cluster:group:south",
        pairCount: 2,
        sourceId: "cluster:group:north",
        targetId: "cluster:group:south",
      },
    ]);
  });

  it("counts a masked relation as one more record of its pair", () => {
    const masked = relation("south-02", "north-02", {
      category: null,
      type: null,
      typeHidden: true,
    });
    const index = indexOf({ ...TWO_GROUPS, edges: [...TWO_GROUPS.edges, masked] });
    const counts = index.bucketLinks.map(({ edgeCount, pairCount }) => ({ edgeCount, pairCount }));

    expect(counts).toEqual([{ edgeCount: 4, pairCount: 2 }]);
  });

  it("totals the characters, groups, pairs and relation records of the response", () => {
    const { totals } = indexOf(TWO_GROUPS);

    expect(totals).toEqual({ characters: 4, groups: 2, pairs: 3, relations: 4 });
  });

  it("takes no count from the degrees and hidden-content flags of the response", () => {
    const graph: CharacterGraphView = {
      ...TWO_GROUPS,
      hiddenContent: { hasHiddenEdges: true, hasLockedEdges: true, truncated: true },
      nodes: TWO_GROUPS.nodes.map((node) => ({ ...node, degree: 40 })),
    };

    expect(indexOf(graph).totals).toEqual({ characters: 4, groups: 2, pairs: 3, relations: 4 });
  });

  it("summarizes the pairs inside each group and towards other groups", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("east"), group("north"), group("south")],
        edges: [
          relation("north-01", "north-02"),
          relation("north-01", "south-01"),
          relation("north-02", "south-01"),
          relation("north-01", "east-01"),
        ],
        nodes: [
          character("north-01", { clusterId: "north" }),
          character("north-02", { clusterId: "north" }),
          character("south-01", { clusterId: "south" }),
          character("east-01", { clusterId: "east" }),
        ],
      }),
    );

    expect(Object.fromEntries(index.summaryByBucketId)).toEqual({
      "cluster:group:east": {
        externalPairCount: 1,
        internalPairCount: 0,
        isLinkedToUngrouped: false,
        linkedGroupCount: 1,
      },
      "cluster:group:north": {
        externalPairCount: 3,
        internalPairCount: 1,
        isLinkedToUngrouped: false,
        linkedGroupCount: 2,
      },
      "cluster:group:south": {
        externalPairCount: 2,
        internalPairCount: 0,
        isLinkedToUngrouped: false,
        linkedGroupCount: 1,
      },
    });
  });

  it("flags a link to the ungrouped bucket apart from the linked groups it counts", () => {
    expect(Object.fromEntries(indexOf(MIXED_GROUPS).summaryByBucketId)).toEqual({
      "cluster:group:none": {
        externalPairCount: 2,
        internalPairCount: 1,
        isLinkedToUngrouped: false,
        linkedGroupCount: 1,
      },
      "cluster:group:north": {
        externalPairCount: 3,
        internalPairCount: 0,
        isLinkedToUngrouped: true,
        linkedGroupCount: 1,
      },
      "cluster:group:south": {
        externalPairCount: 1,
        internalPairCount: 0,
        isLinkedToUngrouped: false,
        linkedGroupCount: 1,
      },
    });
  });
});

describe("buildNetworkIndex member priority", () => {
  it("orders members by pairs, then pairs to other groups, then display name, then id", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north"), group("south")],
        edges: [
          relation("north-7", "north-4"),
          relation("north-7", "north-3"),
          relation("north-7", "north-1"),
          relation("north-6", "south-1"),
          relation("north-6", "south-2"),
          relation("north-5", "north-2"),
          relation("north-5", "south-1"),
        ],
        nodes: [
          character("north-1", { clusterId: "north", displayName: "Zoltan", name: "Zoltan" }),
          character("north-2", { clusterId: "north", displayName: "Zoltan", name: "Zoltan" }),
          character("north-3", { clusterId: "north", displayName: "Borch", name: "Alpha" }),
          character("north-4", { clusterId: "north", displayName: "Aard", name: "Zeta" }),
          character("north-5", { clusterId: "north" }),
          character("north-6", { clusterId: "north" }),
          character("north-7", { clusterId: "north" }),
          character("south-1", { clusterId: "south" }),
          character("south-2", { clusterId: "south" }),
        ],
      }),
    );

    expect(index.bucketById.get("cluster:group:north")?.memberIds).toEqual([
      "north-7",
      "north-6",
      "north-5",
      "north-4",
      "north-3",
      "north-1",
      "north-2",
    ]);
  });

  it("ranks members by the pairs of the response, not by the degree it reports", () => {
    const index = indexOf(
      makeRelationshipGraph({
        clusters: [group("north")],
        edges: [relation("north-2", "north-3"), relation("north-2", "north-1")],
        nodes: [
          character("north-1", { clusterId: "north", degree: 40 }),
          character("north-2", { clusterId: "north", degree: 2 }),
          character("north-3", { clusterId: "north", degree: 1 }),
        ],
      }),
    );

    expect(index.buckets[0]?.memberIds).toEqual(["north-2", "north-1", "north-3"]);
  });
});

describe("toNetworkBucketId", () => {
  it.each([
    { bucketId: "cluster:group:north", key: "north" },
    { bucketId: "cluster:group:none", key: "none" },
  ])("turns the key $key into the bucket id $bucketId", ({ bucketId, key }) => {
    expect(toNetworkBucketId(key)).toBe(bucketId);
  });

  it("finds every bucket again from its key", () => {
    const { buckets } = indexOf(MIXED_CASE);

    expect(buckets.map((bucket) => toNetworkBucketId(bucket.key))).toEqual([
      "cluster:group:none",
      "cluster:group:f2f2f2f2-0000-4000-8000-00000000000a",
    ]);
  });

  it("keys every bucket with a value the URL accepts", () => {
    const keys = indexOf(MIXED_CASE).buckets.map((bucket) => bucket.key);

    expect(keys).toEqual(keys.map(() => expect.stringMatching(/^[a-z0-9_-]{1,64}$/)));
  });
});

describe("toNetworkGroupKeyOf", () => {
  const groupKeyOf = toNetworkGroupKeyOf([
    group("north"),
    group(SHOUTING_GROUP),
    IMPORTANCE_CLUSTER,
  ]);

  it.each<{ clusterId: Nullable<string>; key: string; label: string }>([
    { clusterId: "north", key: "north", label: "a group of the response" },
    {
      clusterId: SHOUTING_GROUP,
      key: "f2f2f2f2-0000-4000-8000-00000000000a",
      label: "a group id in upper case",
    },
    { clusterId: null, key: "none", label: "no cluster" },
    { clusterId: "lost-cluster", key: "none", label: "a cluster missing from the response" },
    { clusterId: IMPORTANCE_CLUSTER.id, key: "none", label: "a cluster that is not a group" },
  ])("keys a character with $label as $key", ({ clusterId, key }) => {
    expect(groupKeyOf({ clusterId })).toBe(key);
  });
});

function character(
  id: string,
  overrides: Partial<CharacterGraphNodeView> = {},
): CharacterGraphNodeView {
  return makeRelationshipGraphNode({ id, ...overrides });
}

function group(id: string, name = id): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name, size: 1 };
}

function indexOf(graph: CharacterGraphView) {
  return buildNetworkIndex({ graph });
}

function relation(
  source: string,
  target: string,
  overrides: Partial<CharacterGraphEdgeView> = {},
): CharacterGraphEdgeView {
  const id = `edge:${source}:${target}`;

  return makeRelationshipGraphEdge({ id, source, target, ...overrides });
}
