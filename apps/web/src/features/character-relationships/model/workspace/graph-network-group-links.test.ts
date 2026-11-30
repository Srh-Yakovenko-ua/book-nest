import type { CharacterGraphClusterView, CharacterGraphView } from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { toNetworkGroupLinks } from "./graph-network-group-links";
import { buildNetworkIndex } from "./graph-network-index";

const MEMBER_IDS = [
  "zeta-01",
  "zeta-02",
  "zeta-03",
  "hub-01",
  "hub-02",
  "alpha-01",
  "far-01",
  "many-01",
  "solo-01",
] as const;

const LINKED_GROUPS = groupedGraph([
  ["edge:hub-01:many-01", "hub-01", "many-01"],
  ["edge:hub-02:many-01", "hub-02", "many-01"],
  ["edge:hub-01:zeta-01", "hub-01", "zeta-01"],
  ["edge:hub-01:alpha-01:a", "hub-01", "alpha-01"],
  ["edge:hub-01:alpha-01:b", "alpha-01", "hub-01"],
  ["edge:hub-01:alpha-01:c", "hub-01", "alpha-01"],
  ["edge:hub-01:hub-02", "hub-01", "hub-02"],
  ["edge:far-01:zeta-02", "far-01", "zeta-02"],
]);

describe("toNetworkGroupLinks", () => {
  it("lists only the links that touch the group", () => {
    expect(linksOf("cluster:group:far")).toEqual([["cluster:group:zeta", 1]]);
  });

  it("ranks the linked groups by unique character pairs, not by relation records", () => {
    expect(linksOf("cluster:group:hub")).toEqual([
      ["cluster:group:many", 2],
      ["cluster:group:zeta", 1],
      ["cluster:group:alpha", 1],
    ]);
  });

  it("keeps the group order of the index for groups with as many pairs", () => {
    expect(linksOf("cluster:group:zeta")).toEqual([
      ["cluster:group:hub", 1],
      ["cluster:group:far", 1],
    ]);
  });

  it.each(["cluster:group:solo", "cluster:group:missing"])("lists no links for %s", (bucketId) => {
    expect(linksOf(bucketId)).toEqual([]);
  });
});

function groupedGraph(
  relations: readonly (readonly [id: string, source: string, target: string])[],
): CharacterGraphView {
  const groupOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
  return makeRelationshipGraph({
    clusters: [...new Set(MEMBER_IDS.map(groupOf))].map((id): CharacterGraphClusterView => ({
      groupType: "family",
      id,
      kind: "group",
      name: id,
      size: 1,
    })),
    edges: relations.map(([id, source, target]) =>
      makeRelationshipGraphEdge({ id, source, target }),
    ),
    nodes: MEMBER_IDS.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
  });
}

function linksOf(bucketId: string): [string, number][] {
  const index = buildNetworkIndex({ graph: LINKED_GROUPS, grouping: "group" });
  return toNetworkGroupLinks({ bucketId, index }).map(({ bucket, link }) => [
    bucket.id,
    link.pairCount,
  ]);
}
