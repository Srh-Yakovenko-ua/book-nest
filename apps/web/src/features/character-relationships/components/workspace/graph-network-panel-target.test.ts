import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NetworkBucket } from "../../model/workspace/graph-network-index";
import type { GraphSceneSelection } from "./graph-scene-context";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGraphConnectionId } from "../../model/workspace/graph-connections";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { buildNetworkScene } from "../../model/workspace/graph-network-scene";
import { toGraphNetworkPanelTarget } from "./graph-network-panel-target";

const BUCKET = {
  north: "cluster:group:north",
  south: "cluster:group:south",
} as const;

const AGGREGATE = {
  geraltToSouth: "aggregate:cluster:group:south:north-01",
  northToSouth: "aggregate:cluster:group:north:cluster:group:south",
} as const;

const INDEX = buildNetworkIndex({
  graph: makeRelationshipGraph({
    clusters: [
      { groupType: "family", id: "north", kind: "group", name: "north", size: 2 },
      { groupType: "family", id: "south", kind: "group", name: "south", size: 1 },
    ],
    edges: [
      makeRelationshipGraphEdge({
        id: "edge:north-01:north-02",
        source: "north-01",
        target: "north-02",
      }),
      makeRelationshipGraphEdge({
        id: "edge:north-01:south-01",
        source: "north-01",
        target: "south-01",
      }),
    ],
    nodes: [
      makeRelationshipGraphNode({ clusterId: "north", id: "north-01", name: "Geralt" }),
      makeRelationshipGraphNode({ clusterId: "north", id: "north-02", name: "Vesemir" }),
      makeRelationshipGraphNode({ clusterId: "south", id: "south-01", name: "Yennefer" }),
    ],
  }),
});

function labelOf(bucket: NetworkBucket): string {
  return `Group ${bucket.key}`;
}

function targetOf({
  focusBucketId = null,
  selection,
}: {
  focusBucketId?: Nullable<string>;
  selection: GraphSceneSelection;
}) {
  const scene = buildNetworkScene({ focusBucketId, index: INDEX });
  const linkById = new Map(
    [...scene.links, ...INDEX.bucketLinks].map((link) => [link.id, link] as const),
  );
  return toGraphNetworkPanelTarget({ focusBucketId, index: INDEX, labelOf, linkById, selection });
}

describe("toGraphNetworkPanelTarget", () => {
  it("opens the short overview of a group picked on the overview", () => {
    const target = targetOf({ selection: { id: BUCKET.north, kind: "group", tab: "members" } });

    expect(target).toMatchObject({
      bucket: { id: BUCKET.north },
      context: "short",
      kind: "group",
      label: "Group north",
      tab: "members",
    });
  });

  it("opens the focus panel of the group whose map is open, on the tab it was left on", () => {
    const target = targetOf({
      focusBucketId: BUCKET.north,
      selection: { id: BUCKET.north, kind: "group", tab: "links" },
    });

    expect(target).toMatchObject({
      bucket: { id: BUCKET.north },
      context: "focused",
      kind: "group",
      tab: "links",
    });
  });

  it("opens the short overview of an outside group picked on a group map", () => {
    const target = targetOf({
      focusBucketId: BUCKET.north,
      selection: { id: BUCKET.south, kind: "group", tab: "members" },
    });

    expect(target).toMatchObject({ bucket: { id: BUCKET.south }, context: "short", kind: "group" });
  });

  it("opens the details of a picked character", () => {
    const target = targetOf({
      focusBucketId: BUCKET.north,
      selection: { id: "north-01", kind: "character" },
    });

    expect(target).toMatchObject({ kind: "character", node: { displayName: "Geralt" } });
  });

  it("opens a direct connection with both of its characters", () => {
    const target = targetOf({
      focusBucketId: BUCKET.north,
      selection: { id: toGraphConnectionId("north-01", "north-02"), kind: "connection" },
    });

    expect(target).toMatchObject({
      first: { displayName: "Geralt" },
      kind: "connection",
      second: { displayName: "Vesemir" },
    });
  });

  it("opens the link between two groups of the overview", () => {
    const target = targetOf({ selection: { id: AGGREGATE.northToSouth, kind: "aggregate" } });

    expect(target).toMatchObject({
      ends: {
        first: { bucket: { id: BUCKET.north }, kind: "group", label: "Group north" },
        kind: "groups",
        second: { bucket: { id: BUCKET.south }, kind: "group", label: "Group south" },
      },
      kind: "aggregate",
      link: { id: AGGREGATE.northToSouth, pairCount: 1 },
    });
  });

  it("puts the group whose map is open first in a link between two groups", () => {
    const target = targetOf({
      focusBucketId: BUCKET.south,
      selection: { id: AGGREGATE.northToSouth, kind: "aggregate" },
    });

    expect(target).toMatchObject({
      ends: {
        first: { bucket: { id: BUCKET.south } },
        kind: "groups",
        second: { bucket: { id: BUCKET.north } },
      },
    });
  });

  it("opens the link of a character with an outside group, the character first", () => {
    const target = targetOf({
      focusBucketId: BUCKET.north,
      selection: { id: AGGREGATE.geraltToSouth, kind: "aggregate" },
    });

    expect(target).toMatchObject({
      ends: {
        first: { kind: "character", label: "Geralt", node: { id: "north-01" } },
        kind: "characterGroup",
        second: { bucket: { id: BUCKET.south }, kind: "group", label: "Group south" },
      },
      kind: "aggregate",
      link: { id: AGGREGATE.geraltToSouth },
    });
  });

  it.each<{ label: string; selection: GraphSceneSelection }>([
    { label: "nothing is picked", selection: null },
    { label: "the picked character is gone", selection: { id: "north-09", kind: "character" } },
    {
      label: "the picked group is gone",
      selection: { id: "cluster:group:west", kind: "group", tab: "members" },
    },
    { label: "the picked link is gone", selection: { id: "aggregate:missing", kind: "aggregate" } },
    {
      label: "the picked connection is gone",
      selection: { id: toGraphConnectionId("north-02", "south-01"), kind: "connection" },
    },
  ])("opens no panel when $label", ({ selection }) => {
    expect(targetOf({ focusBucketId: BUCKET.north, selection })).toBeNull();
  });
});
