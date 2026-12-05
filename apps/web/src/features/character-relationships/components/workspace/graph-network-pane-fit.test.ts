import type { CharacterGraphClusterView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { RelationshipGraphPoint } from "../../model/relationship-graph-layout";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { layoutNetworkScene } from "../../model/workspace/graph-network-layout";
import { buildNetworkScene } from "../../model/workspace/graph-network-scene";
import { fitsNetworkPane } from "./graph-network-pane-fit";
import { GRAPH_PERSON_CONTROLS_COVER, GRAPH_PERSON_NO_COVER } from "./use-graph-person-camera";

type Placed = [string, RelationshipGraphPoint];

const PANE = { height: 800, width: 1200 } as const;

const CHARACTER = {
  first: "0b0b0b0b-0000-4000-8000-000000000001",
  second: "0b0b0b0b-0000-4000-8000-000000000002",
} as const;

const GROUP_ROW = [0, 340, 680, 1020, 1360].map((x, step): Placed => [
  `cluster:group:g${step}`,
  { x, y: 0 },
]);

const GROUP_MAP_ROW = GROUP_ROW.map(([id, point], step): Placed =>
  step === 2 ? [CHARACTER.first, point] : [id, point],
);

const KEEP_LINKS: [string, string][] = [
  ["keep-02", "keep-03"],
  ["keep-06", "keep-01"],
  ["keep-04", "keep-03"],
  ["keep-08", "keep-01"],
  ["keep-01", "keep-07"],
  ["keep-01", "keep-05"],
  ["keep-02", "dragon-01"],
  ["keep-02", "dragon-02"],
  ["keep-02", "dragon-03"],
  ["keep-01", "dragon-04"],
  ["keep-05", "dragon-05"],
  ["keep-02", "tide-01"],
  ["keep-04", "tide-02"],
  ["keep-03", "tide-03"],
  ["keep-06", "stone-01"],
  ["keep-08", "stone-01"],
  ["keep-01", "stone-01"],
  ["keep-07", "stone-01"],
];

function fits(positions: readonly Placed[]): boolean {
  return fitsNetworkPane({
    cover: GRAPH_PERSON_NO_COVER,
    pane: PANE,
    positions: new Map(positions),
  });
}

describe("fitsNetworkPane", () => {
  it("fits a map with nothing on it", () => {
    expect(fits([])).toBe(true);
  });

  it("fits two characters side by side", () => {
    expect(
      fits([
        [CHARACTER.first, { x: 0, y: 0 }],
        [CHARACTER.second, { x: 300, y: 0 }],
      ]),
    ).toBe(true);
  });

  it("does not fit a grid of four hundred characters", () => {
    const grid = Array.from({ length: 400 }, (_, cell): Placed => [
      `0c0c0c0c-0000-4000-8000-${String(cell).padStart(12, "0")}`,
      { x: (cell % 20) * 200, y: Math.floor(cell / 20) * 200 },
    ]);

    expect(fits(grid)).toBe(false);
  });

  it("does not fit an overview row of groups that would need a zoom under 0.8", () => {
    expect(fits(GROUP_ROW)).toBe(false);
  });

  it("fits the same row as a group map, where a zoom down to 0.5 stays readable", () => {
    expect(fits(GROUP_MAP_ROW)).toBe(true);
  });

  it("fits a group map whose cards all show although the title band above its members runs past the pane", () => {
    expect(
      fits([
        [CHARACTER.first, { x: 0, y: 0 }],
        [CHARACTER.second, { x: 0, y: 1360 }],
        ["cluster:group:g1", { x: 400, y: 680 }],
      ]),
    ).toBe(true);
  });

  it("does not fit a group map once a neighbour group card runs past the pane", () => {
    expect(
      fits([
        [CHARACTER.first, { x: 0, y: 0 }],
        [CHARACTER.second, { x: 0, y: 1360 }],
        ["cluster:group:g1", { x: 400, y: 1520 }],
      ]),
    ).toBe(false);
  });

  it("fits a group of eight members and three neighbour groups beside the panel at 1001 by 554", () => {
    expect(
      fitsNetworkPane({
        cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
        pane: { height: 554, width: 1001 },
        positions: keepGroupPositions(),
      }),
    ).toBe(true);
  });
});

function keepGroupPositions() {
  const groupOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
  const memberIds = [...new Set(KEEP_LINKS.flat())];
  const toCluster = (id: string): CharacterGraphClusterView => ({
    groupType: "family",
    id,
    kind: "group",
    name: id,
    size: 1,
  });
  const graph = makeRelationshipGraph({
    clusters: [...new Set(memberIds.map(groupOf))].map(toCluster),
    edges: KEEP_LINKS.map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: memberIds.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
  });
  const scene = buildNetworkScene({
    focusBucketId: "cluster:group:keep",
    index: buildNetworkIndex({ graph }),
  });
  return layoutNetworkScene(scene);
}
