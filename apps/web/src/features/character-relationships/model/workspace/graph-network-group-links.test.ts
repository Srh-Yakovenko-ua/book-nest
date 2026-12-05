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

const STRAY_IDS = ["stray-01", "stray-02", "stray-03"] as const;

const LINKED_GROUPS = groupedGraph([
  ["edge:hub-01:many-01", "hub-01", "many-01"],
  ["edge:hub-02:many-01", "hub-02", "many-01"],
  ["edge:hub-01:zeta-01", "hub-01", "zeta-01"],
  ["edge:hub-01:alpha-01:a", "hub-01", "alpha-01"],
  ["edge:hub-01:alpha-01:b", "alpha-01", "hub-01"],
  ["edge:hub-01:alpha-01:c", "hub-01", "alpha-01"],
  ["edge:hub-01:hub-02", "hub-01", "hub-02"],
  ["edge:far-01:zeta-02", "far-01", "zeta-02"],
  ["edge:hub-01:stray-01", "hub-01", "stray-01"],
  ["edge:hub-02:stray-02", "stray-02", "hub-02"],
  ["edge:hub-01:stray-03", "hub-01", "stray-03"],
]);

const LINKED_INDEX = buildNetworkIndex({ graph: LINKED_GROUPS });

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

  it("carries the whole aggregate link of every linked group", () => {
    const { groups } = toNetworkGroupLinks({ bucketId: "cluster:group:hub", index: LINKED_INDEX });

    expect(groups.map(({ link }) => [link.id, link.pairCount, link.edgeCount])).toEqual([
      ["aggregate:cluster:group:hub:cluster:group:many", 2, 2],
      ["aggregate:cluster:group:hub:cluster:group:zeta", 1, 1],
      ["aggregate:cluster:group:alpha:cluster:group:hub", 1, 3],
    ]);
  });

  it("reports the link to the characters without a group apart from the linked groups", () => {
    const links = toNetworkGroupLinks({ bucketId: "cluster:group:hub", index: LINKED_INDEX });

    expect(links.groups.map(({ bucket }) => bucket.id)).not.toContain("cluster:group:none");
    expect(links.ungrouped).toMatchObject({
      bucket: { id: "cluster:group:none", label: { kind: "ungrouped" } },
      link: { id: "aggregate:cluster:group:hub:cluster:group:none", pairCount: 3 },
    });
  });

  it("lists the groups linked to the characters without a group", () => {
    expect(linksOf("cluster:group:none")).toEqual([["cluster:group:hub", 3]]);
  });

  it.each([
    "cluster:group:none",
    "cluster:group:zeta",
    "cluster:group:solo",
    "cluster:group:missing",
  ])("reports no link to the characters without a group for %s", (bucketId) => {
    expect(toNetworkGroupLinks({ bucketId, index: LINKED_INDEX }).ungrouped).toBeNull();
  });

  it.each<[string, number]>([
    ["cluster:group:hub", 3],
    ["cluster:group:zeta", 2],
    ["cluster:group:far", 1],
    ["cluster:group:none", 1],
    ["cluster:group:solo", 0],
  ])("lists as many linked groups for %s as its summary counts, %i", (bucketId, count) => {
    const { groups } = toNetworkGroupLinks({ bucketId, index: LINKED_INDEX });

    expect(groups).toHaveLength(count);
    expect(LINKED_INDEX.summaryByBucketId.get(bucketId)?.linkedGroupCount).toBe(count);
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
    nodes: [
      ...MEMBER_IDS.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
      ...STRAY_IDS.map((id) => makeRelationshipGraphNode({ clusterId: null, id })),
    ],
  });
}

function linksOf(bucketId: string): [string, number][] {
  return toNetworkGroupLinks({ bucketId, index: LINKED_INDEX }).groups.map(({ bucket, link }) => [
    bucket.id,
    link.pairCount,
  ]);
}
