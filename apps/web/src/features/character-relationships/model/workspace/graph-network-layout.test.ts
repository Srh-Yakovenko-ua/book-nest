import type { CharacterGraphClusterView, CharacterGraphView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type { NetworkIndex } from "./graph-network-index";
import type { NetworkScene } from "./graph-network-scene";
import type { GraphWorkspacePositions } from "./graph-workspace-layout";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { buildNetworkIndex, isNetworkClusterId } from "./graph-network-index";
import {
  layoutNetworkScene,
  NETWORK_LAYOUT,
  toNetworkMemberZone,
  toNetworkZoneBounds,
} from "./graph-network-layout";
import { buildNetworkScene } from "./graph-network-scene";
import { GRAPH_NODE_BOX } from "./graph-workspace-layout";

type FocusScene = Extract<NetworkScene, { kind: "focus" }>;

type LinkLine = {
  end: RelationshipGraphPoint;
  id: string;
  sourceId: string;
  start: RelationshipGraphPoint;
  targetId: string;
};

const LARGE = {
  characters: 176,
  groups: 21,
  membersPerGroup: 8,
  offsets: [1, 3, 5, 8, 11, 16],
  pairs: 335,
  stride: 37,
} as const;

const CROWD_BUCKET = "cluster:group:crowd";

const CROWD = groupedGraph({
  links: [
    ...range(1, 29).map((position): [string, string] => [
      `crowd-${pad(position)}`,
      `crowd-${pad(position + 1)}`,
    ]),
    ...range(1, 12).map((position): [string, string] => [
      `crowd-${pad(position)}`,
      `r${pad(position)}-01`,
    ]),
  ],
  memberIds: [
    ...range(1, 30).map((position) => `crowd-${pad(position)}`),
    ...range(1, 12).map((position) => `r${pad(position)}-01`),
  ],
});

const TOPOLOGY = groupedGraph({
  links: [
    ["kilo-01", "alpha-01"],
    ["kilo-01", "alpha-02"],
    ["kilo-02", "alpha-03"],
    ["kilo-02", "bravo-01"],
  ],
  memberIds: [
    "alpha-01",
    "alpha-02",
    "alpha-03",
    "bravo-01",
    "bravo-02",
    "kilo-01",
    "kilo-02",
    "zulu-01",
    "zulu-02",
  ],
});

const TWELVE_UNLINKED = groupedGraph({
  links: [],
  memberIds: range(1, 12).map((position) => `solo${pad(position)}-01`),
});

const CHAIN = groupedGraph({
  links: [
    ["delta-01", "alpha-01"],
    ["alpha-01", "echo-01"],
    ["echo-01", "bravo-01"],
    ["bravo-01", "charlie-01"],
  ],
  memberIds: ["alpha-01", "bravo-01", "charlie-01", "delta-01", "echo-01"],
});

const HOME_BUCKET = "cluster:group:home";

const HOME = groupedGraph({
  links: [
    ["home-01", "home-02"],
    ["home-02", "home-03"],
    ["home-03", "home-01"],
    ["home-04", "home-01"],
    ["home-05", "away-01"],
  ],
  memberIds: [
    "away-01",
    "home-01",
    "home-02",
    "home-03",
    "home-04",
    "home-05",
    "home-06",
    "home-07",
  ],
});

const KEEP_BUCKET = "cluster:group:keep";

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

const KEEP = groupedGraph({ links: KEEP_LINKS, memberIds: [...new Set(KEEP_LINKS.flat())] });

const STAR_LINKS = range(1, 8).map((position): [string, string] => [
  `hub-${pad(position)}`,
  `leaf${pad(position)}-01`,
]);

const STAR = groupedGraph({ links: STAR_LINKS, memberIds: STAR_LINKS.flat() });

const STAR_WITH_LONERS = groupedGraph({
  links: STAR_LINKS,
  memberIds: [
    ...STAR_LINKS.flat(),
    ...range(1, 5).flatMap((group) => range(1, 3).map((member) => `loner${group}-${pad(member)}`)),
  ],
});

const ROW = {
  bucketId: "cluster:group:row",
  memberIds: ["row-a", "row-c", "row-g"],
  neighborId: "cluster:group:tower",
  neighborMemberIds: ["tower-01", "tower-02", "tower-03"],
} as const;

const LEFT_LEANING_LINKS: [string, string][] = [
  ["row-a", "tower-01"],
  ["row-a", "tower-02"],
  ["row-a", "tower-03"],
  ["row-c", "tower-01"],
  ["row-g", "tower-01"],
];

describe("layoutNetworkScene overview", () => {
  it("keeps every group card of a large map apart once all groups are shown", () => {
    const positions = layoutNetworkScene(overviewOf(indexOf(largeGraph())));

    expect({ overlaps: overlapsOf(positions), placed: positions.size }).toEqual({
      overlaps: [],
      placed: 22,
    });
  });

  it("puts the group with the most pairs at the origin", () => {
    const positions = layoutNetworkScene(overviewOf(indexOf(TOPOLOGY)));

    expect(positions.get("cluster:group:kilo")).toEqual({ x: 0, y: 0 });
  });

  it("puts the group most paired with the first one in a neighbouring cell", () => {
    const positions = layoutNetworkScene(overviewOf(indexOf(TOPOLOGY)));
    const hub = positions.get("cluster:group:kilo") ?? { x: Infinity, y: Infinity };
    const partner = positions.get("cluster:group:alpha") ?? { x: -Infinity, y: -Infinity };
    const cell = {
      height: GRAPH_NODE_BOX.cluster.height + NETWORK_LAYOUT.overview.bucketGap,
      width: GRAPH_NODE_BOX.cluster.width + NETWORK_LAYOUT.overview.bucketGap,
    };

    const cellDistance = Math.max(
      Math.abs(partner.x - hub.x) / cell.width,
      Math.abs(partner.y - hub.y) / cell.height,
    );

    expect(cellDistance).toBe(1);
  });

  it("places the groups the same way on every run", () => {
    const first = layoutNetworkScene(overviewOf(indexOf(largeGraph())));
    const second = layoutNetworkScene(overviewOf(indexOf(largeGraph())));

    expect(second).toEqual(first);
  });

  it("places the groups the same way whatever order the response lists them in", () => {
    const listed = layoutNetworkScene(overviewOf(indexOf(largeGraph())));
    const reordered = layoutNetworkScene(overviewOf(indexOf(reversed(largeGraph()))));

    expect(reordered).toEqual(listed);
  });

  it("lays twelve groups out wider than tall, in five columns and three rows", () => {
    const positions = layoutNetworkScene(overviewOf(indexOf(TWELVE_UNLINKED)));
    const points = [...positions.values()];
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const width = Math.max(...xs) - Math.min(...xs) + GRAPH_NODE_BOX.cluster.width;
    const height = Math.max(...ys) - Math.min(...ys) + GRAPH_NODE_BOX.cluster.height;

    expect({
      columns: new Set(xs).size,
      isWider: width > height,
      placed: positions.size,
      rows: new Set(ys).size,
    }).toEqual({ columns: 5, isWider: true, placed: 12, rows: 3 });
  });

  it("puts every group without links in rows below every linked group", () => {
    const positions = [...layoutNetworkScene(overviewOf(indexOf(STAR_WITH_LONERS)))];
    const ysOf = (isLoner: boolean) =>
      positions
        .filter(([id]) => id.startsWith("cluster:group:loner") === isLoner)
        .map(([, point]) => point.y);
    const linkedYs = ysOf(false);
    const lonerYs = ysOf(true);

    expect({
      isBelow: Math.min(...lonerYs) - Math.max(...linkedYs) >= 160,
      linked: linkedYs.length,
      loners: lonerYs.length,
    }).toEqual({ isBelow: true, linked: 9, loners: 5 });
  });

  it("keeps the linked groups in place when a group without links is added", () => {
    const loner = groupedGraph({
      links: [],
      memberIds: range(1, 4).map((member) => `aaa-${pad(member)}`),
    });
    const grown = {
      ...TOPOLOGY,
      clusters: [...TOPOLOGY.clusters, ...loner.clusters],
      nodes: [...TOPOLOGY.nodes, ...loner.nodes],
    };
    const before = layoutNetworkScene(overviewOf(indexOf(TOPOLOGY)));
    const after = layoutNetworkScene(overviewOf(indexOf(grown)));
    const linkedIds = ["cluster:group:alpha", "cluster:group:bravo", "cluster:group:kilo"];

    expect({
      placed: [before.size, after.size],
      positions: linkedIds.map((id) => after.get(id)),
    }).toEqual({ placed: [4, 5], positions: linkedIds.map((id) => before.get(id)) });
  });

  it.each([
    { graph: STAR, label: "a hub with eight groups around it", links: 8 },
    { graph: CHAIN, label: "a chain of five groups", links: 4 },
    { graph: TOPOLOGY, label: "a hub with two partners", links: 2 },
  ])("draws $label without crossing links or links through cards", ({ graph, links }) => {
    const scene = overviewOf(indexOf(graph));
    const positions = layoutNetworkScene(scene);
    const lines = linesOf(scene, positions);

    expect({
      cardsCrossed: cardsCrossedOf({ lines, positions }),
      crossings: crossingsOf(lines),
      links: lines.length,
    }).toEqual({ cardsCrossed: [], crossings: [], links });
  });
});

describe("toNetworkMemberZone", () => {
  it("draws no zone without members", () => {
    expect(toNetworkMemberZone([])).toBeNull();
  });

  it("pads the card of a single member by 32 px and reserves 48 px above it for the title", () => {
    expect(toNetworkMemberZone([{ x: 0, y: 0 }])).toEqual({
      maxX: 104,
      maxY: 88,
      minX: -104,
      minY: -136,
    });
  });

  it("spans the cards of every member with the title band on top", () => {
    const zone = toNetworkMemberZone([
      { x: 0, y: 0 },
      { x: 200, y: 160 },
    ]);

    expect(zone).toEqual({ maxX: 304, maxY: 248, minX: -104, minY: -136 });
  });
});

describe("toNetworkZoneBounds", () => {
  it("pads member bounds by 32 px and adds 48 px for the title on top", () => {
    expect(toNetworkZoneBounds({ maxX: 100, maxY: 50, minX: 0, minY: 0 })).toEqual({
      maxX: 132,
      maxY: 82,
      minX: -32,
      minY: -80,
    });
  });
});

describe("layoutNetworkScene focus", () => {
  it("keeps member and neighbour cards apart in every group of a large map", () => {
    const index = indexOf(largeGraph());
    const problems = index.buckets.flatMap((bucket) => {
      const scene = focusOf({ bucketId: bucket.id, index });
      const positions = layoutNetworkScene(scene);
      const unplaced = [...scene.memberIds, ...scene.neighbors.map((neighbor) => neighbor.id)]
        .filter((id) => !positions.has(id))
        .map((id) => `${id} is not placed`);
      return [...overlapsOf(positions), ...unplaced];
    });

    expect({ buckets: index.buckets.length, problems }).toEqual({ buckets: 22, problems: [] });
  });

  it("keeps the cards of a crowded group apart", () => {
    const positions = layoutNetworkScene(
      focusOf({ bucketId: CROWD_BUCKET, index: indexOf(CROWD) }),
    );

    expect({ overlaps: overlapsOf(positions), placed: positions.size }).toEqual({
      overlaps: [],
      placed: 42,
    });
  });

  it("places neighbour cards outside the zone drawn around the members", () => {
    const index = indexOf(largeGraph());
    const scenes = index.buckets.map((bucket) => focusOf({ bucketId: bucket.id, index }));
    const intrusions = scenes.flatMap((scene) => intrusionsOf(scene, layoutNetworkScene(scene)));
    const checked = scenes.reduce((sum, scene) => sum + scene.neighbors.length, 0);

    expect({ checked, intrusions }).toEqual({
      checked: neighbourTotalOf(largeGraph()),
      intrusions: [],
    });
  });

  it("puts members without pairs inside the group in rows below those with them", () => {
    const positions = layoutNetworkScene(focusOf({ bucketId: HOME_BUCKET, index: indexOf(HOME) }));
    const ysOf = (ids: readonly string[]) => ids.flatMap((id) => positions.get(id)?.y ?? []);
    const linkedYs = ysOf(["home-01", "home-02", "home-03", "home-04"]);
    const looseYs = ysOf(["home-05", "home-06", "home-07"]);

    expect({
      isBelow: Math.min(...looseYs) - Math.max(...linkedYs) >= 144,
      linked: linkedYs.length,
      loose: looseYs.length,
    }).toEqual({ isBelow: true, linked: 4, loose: 3 });
  });

  it("places a focused group the same way whatever order the response lists it in", () => {
    const listed = indexOf(largeGraph());
    const reordered = indexOf(reversed(largeGraph()));
    const bucketId = "cluster:group:g00";

    expect(layoutNetworkScene(focusOf({ bucketId, index: reordered }))).toEqual(
      layoutNetworkScene(focusOf({ bucketId, index: listed })),
    );
  });

  it("keeps every link of a neighbour leaning to an end member clear of the other members", () => {
    const scene = rowSceneOf(LEFT_LEANING_LINKS);
    const positions = layoutNetworkScene(scene);
    const lines = linesOf(scene, positions);

    expect({ cardsCrossed: cardsCrossedOf({ lines, positions }), links: lines.length }).toEqual({
      cardsCrossed: [],
      links: 3,
    });
  });

  it("puts a neighbour leaning to the left end member above the row on that side", () => {
    const tower = layoutNetworkScene(rowSceneOf(LEFT_LEANING_LINKS)).get(ROW.neighborId);

    expect({ isAbove: (tower?.y ?? 0) < 0, isLeft: (tower?.x ?? 0) < 0 }).toEqual({
      isAbove: true,
      isLeft: true,
    });
    expect(tower?.x).toBeCloseTo(-115.47, 2);
    expect(tower?.y).toBeCloseTo(-200, 2);
  });

  it("puts a neighbour paired only with an end member diagonally off the row on that side", () => {
    const positions = layoutNetworkScene(rowSceneOf([["row-g", "tower-01"]]));
    const row = memberRowOf(positions);
    const tower = positions.get(ROW.neighborId) ?? { x: row.centerX, y: row.y };
    const paired = positions.get("row-g") ?? { x: row.centerX, y: row.y };
    const side = Math.sign(paired.x - row.centerX);

    expect({
      isEnd: row.endIds.includes("row-g"),
      isOnPairedSide: Math.sign(tower.x - row.centerX) === side,
    }).toEqual({ isEnd: true, isOnPairedSide: true });
    expect(tower.x - row.centerX).toBeCloseTo(200 * side, 2);
    expect(tower.y - row.y).toBeCloseTo(200 * side, 2);
  });

  it("centres a neighbour paired equally with the whole row on the perpendicular of it", () => {
    const positions = layoutNetworkScene(
      rowSceneOf([
        ["row-a", "tower-01"],
        ["row-c", "tower-01"],
        ["row-g", "tower-01"],
      ]),
    );
    const row = memberRowOf(positions);
    const tower = positions.get(ROW.neighborId) ?? { x: row.centerX, y: row.y };

    expect({
      areEndsPaired: ["row-a", "row-g"].every((id) => row.endIds.includes(id)),
      isOffAxis: Math.abs(tower.y - row.y) > 1,
    }).toEqual({ areEndsPaired: true, isOffAxis: true });
    expect(tower.x).toBeCloseTo(row.centerX, 2);
    expect(tower.y).toBeCloseTo(-200, 2);
  });

  it("keeps a group of three members and its one neighbour within 600 units of width", () => {
    const positions = layoutNetworkScene(rowSceneOf(LEFT_LEANING_LINKS));
    const sides = [...positions].flatMap(([id, center]) => [
      center.x - boxOf(id).width / 2,
      center.x + boxOf(id).width / 2,
    ]);

    expect({
      isNeighbourPlaced: positions.has(ROW.neighborId),
      width: Math.round(Math.max(...sides) - Math.min(...sides)),
    }).toEqual({ isNeighbourPlaced: true, width: 496 });
  });

  it("brings two neighbours of one end member inside the ring without overlaps or crossed cards", () => {
    const scene = rowSceneOf([
      ["row-a", "tower-01"],
      ["row-a", "tower-02"],
      ["row-a", "spire-01"],
    ]);
    const positions = layoutNetworkScene(scene);
    const row = memberRowOf(positions);
    const insideRing = scene.neighbors
      .filter(({ id }) => {
        const point = positions.get(id);
        return point !== undefined && Math.hypot(point.x - row.centerX, point.y - row.y) < 464;
      })
      .map(({ id }) => id)
      .sort((left, right) => left.localeCompare(right));

    expect({
      cardsCrossed: cardsCrossedOf({ lines: linesOf(scene, positions), positions }),
      insideRing,
      overlaps: overlapsOf(positions),
    }).toEqual({
      cardsCrossed: [],
      insideRing: ["cluster:group:spire", ROW.neighborId],
      overlaps: [],
    });
  });

  it("keeps a group with neighbours paired from several sides apart and outside its member zone", () => {
    const scene = focusOf({ bucketId: KEEP_BUCKET, index: indexOf(KEEP) });
    const positions = layoutNetworkScene(scene);

    expect({
      intrusions: intrusionsOf(scene, positions),
      overlaps: overlapsOf(positions),
      placed: positions.size,
    }).toEqual({ intrusions: [], overlaps: [], placed: 11 });
  });

  it.each<{ label: string; neighbours: number; scene: FocusScene }>([
    {
      label: "a crowded group",
      neighbours: 12,
      scene: focusOf({ bucketId: CROWD_BUCKET, index: indexOf(CROWD) }),
    },
    {
      label: "a group with members without pairs",
      neighbours: 1,
      scene: focusOf({ bucketId: HOME_BUCKET, index: indexOf(HOME) }),
    },
    {
      label: "a hub paired with eight groups",
      neighbours: 8,
      scene: focusOf({ bucketId: "cluster:group:hub", index: indexOf(STAR) }),
    },
    {
      label: "a hub beside groups without links",
      neighbours: 8,
      scene: focusOf({ bucketId: "cluster:group:hub", index: indexOf(STAR_WITH_LONERS) }),
    },
    {
      label: "a row with a neighbour leaning to one end",
      neighbours: 1,
      scene: rowSceneOf(LEFT_LEANING_LINKS),
    },
    {
      label: "a row with two neighbours of one end member",
      neighbours: 2,
      scene: rowSceneOf([
        ["row-a", "tower-01"],
        ["row-a", "tower-02"],
        ["row-a", "spire-01"],
      ]),
    },
    {
      label: "a row with a neighbour paired with every member",
      neighbours: 1,
      scene: rowSceneOf([
        ["row-a", "tower-01"],
        ["row-c", "tower-01"],
        ["row-g", "tower-01"],
      ]),
    },
  ])("keeps every neighbour of $label clear of the titled member zone", ({ neighbours, scene }) => {
    expect({
      intrusions: intrusionsOf(scene, layoutNetworkScene(scene)),
      neighbours: scene.neighbors.length,
    }).toEqual({ intrusions: [], neighbours });
  });

  it("places a neighbour of a focused group the same way on every run", () => {
    expect(layoutNetworkScene(rowSceneOf(LEFT_LEANING_LINKS))).toEqual(
      layoutNetworkScene(rowSceneOf(LEFT_LEANING_LINKS)),
    );
  });
});

function boxOf(id: string) {
  return isNetworkClusterId(id) ? GRAPH_NODE_BOX.cluster : GRAPH_NODE_BOX.character;
}

function cardsCrossedOf({
  lines,
  positions,
}: {
  lines: readonly LinkLine[];
  positions: GraphWorkspacePositions;
}): string[] {
  return lines.flatMap((line) =>
    [...positions].flatMap(([id, center]) => {
      if (id === line.sourceId || id === line.targetId) return [];
      return passesThrough({ box: boxOf(id), center, line }) ? [`${line.id} crosses ${id}`] : [];
    }),
  );
}

function crossingsOf(lines: readonly LinkLine[]): string[] {
  return lines.flatMap((left, position) =>
    lines.slice(position + 1).flatMap((right) => {
      const sharesEnd = [left.sourceId, left.targetId].some(
        (id) => id === right.sourceId || id === right.targetId,
      );
      const isCrossing =
        sideOf(right.start, left) * sideOf(right.end, left) < 0 &&
        sideOf(left.start, right) * sideOf(left.end, right) < 0;
      return !sharesEnd && isCrossing ? [`${left.id} crosses ${right.id}`] : [];
    }),
  );
}

function focusOf({ bucketId, index }: { bucketId: string; index: NetworkIndex }): FocusScene {
  const scene = buildNetworkScene({ focusBucketId: bucketId, index });
  if (scene.kind !== "focus") throw new Error(`no focus scene for ${bucketId}`);
  return scene;
}

function groupedGraph({
  links,
  memberIds,
}: {
  links: readonly (readonly [string, string])[];
  memberIds: readonly string[];
}): CharacterGraphView {
  const groupOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
  return makeRelationshipGraph({
    clusters: [...new Set(memberIds.map(groupOf))].map(toGroupCluster),
    edges: links.map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: memberIds.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
  });
}

function indexOf(graph: CharacterGraphView): NetworkIndex {
  return buildNetworkIndex({ graph });
}

function intrusionsOf(scene: FocusScene, positions: GraphWorkspacePositions): string[] {
  const zone = toNetworkMemberZone(scene.memberIds.flatMap((id) => positions.get(id) ?? []));
  if (zone === null) return [`${scene.bucket.id} has no placed members`];
  const card = GRAPH_NODE_BOX.cluster;
  return scene.neighbors.flatMap((neighbor) => {
    const point = positions.get(neighbor.id);
    if (point === undefined) return [`${neighbor.id} is not placed`];
    const isApart =
      point.x + card.width / 2 <= zone.minX ||
      point.x - card.width / 2 >= zone.maxX ||
      point.y + card.height / 2 <= zone.minY ||
      point.y - card.height / 2 >= zone.maxY;
    return isApart ? [] : [`${neighbor.id} sits in the member zone of ${scene.bucket.id}`];
  });
}

function largeGraph(): CharacterGraphView {
  const groupIds = range(0, LARGE.groups - 1).map((position) => `g${pad(position)}`);
  const grouped = LARGE.groups * LARGE.membersPerGroup;
  return makeRelationshipGraph({
    clusters: groupIds.map(toGroupCluster),
    edges: range(0, LARGE.pairs - 1).map((position) => {
      const source = (position * LARGE.stride) % LARGE.characters;
      const offset = LARGE.offsets[position % LARGE.offsets.length] ?? 1;
      return makeRelationshipGraphEdge({
        id: `e${pad(position, 3)}`,
        source: `c${pad(source, 3)}`,
        target: `c${pad((source + offset) % LARGE.characters, 3)}`,
      });
    }),
    nodes: range(0, LARGE.characters - 1).map((position) =>
      makeRelationshipGraphNode({
        clusterId: position < grouped ? `g${pad(position % LARGE.groups)}` : null,
        id: `c${pad(position, 3)}`,
      }),
    ),
  });
}

function linesOf(scene: NetworkScene, positions: GraphWorkspacePositions): LinkLine[] {
  return scene.links.flatMap((link) => {
    const start = positions.get(link.sourceId);
    const end = positions.get(link.targetId);
    if (start === undefined || end === undefined) return [];
    return [{ end, id: link.id, sourceId: link.sourceId, start, targetId: link.targetId }];
  });
}

function memberRowOf(positions: GraphWorkspacePositions): {
  centerX: number;
  endIds: string[];
  y: number;
} {
  const members = ROW.memberIds
    .flatMap((id) => {
      const point = positions.get(id);
      return point === undefined ? [] : [{ id, x: point.x, y: point.y }];
    })
    .sort((left, right) => left.x - right.x);
  const first = members[0];
  const last = members.at(-1);
  if (first === undefined || last === undefined) throw new Error("the member row is not placed");
  return { centerX: (first.x + last.x) / 2, endIds: [first.id, last.id], y: first.y };
}

function neighbourTotalOf(graph: CharacterGraphView): number {
  const groupById = new Map(graph.nodes.map((node) => [node.id, node.clusterId ?? "ungrouped"]));
  const groupPairs = new Set(
    graph.edges.flatMap((edge) => {
      const source = groupById.get(edge.source);
      const target = groupById.get(edge.target);
      if (source === undefined || target === undefined || source === target) return [];
      return [source < target ? `${source}|${target}` : `${target}|${source}`];
    }),
  );
  return 2 * groupPairs.size;
}

function overlapsOf(positions: GraphWorkspacePositions): string[] {
  const placed = [...positions];
  return placed.flatMap(([leftId, left], position) =>
    placed.slice(position + 1).flatMap(([rightId, right]) => {
      const leftBox = boxOf(leftId);
      const rightBox = boxOf(rightId);
      const isApart =
        Math.abs(left.x - right.x) >= (leftBox.width + rightBox.width) / 2 ||
        Math.abs(left.y - right.y) >= (leftBox.height + rightBox.height) / 2;
      return isApart ? [] : [`${leftId} overlaps ${rightId}`];
    }),
  );
}

function overviewOf(index: NetworkIndex): NetworkScene {
  return buildNetworkScene({ focusBucketId: null, index });
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

function passesThrough({
  box,
  center,
  line,
}: {
  box: { height: number; width: number };
  center: RelationshipGraphPoint;
  line: LinkLine;
}): boolean {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const limits: [number, number][] = [
    [-dx, line.start.x - (center.x - box.width / 2)],
    [dx, center.x + box.width / 2 - line.start.x],
    [-dy, line.start.y - (center.y - box.height / 2)],
    [dy, center.y + box.height / 2 - line.start.y],
  ];
  let enter = 0;
  let exit = 1;
  for (const [step, room] of limits) {
    if (step === 0 && room <= 0) return false;
    if (step < 0) enter = Math.max(enter, room / step);
    if (step > 0) exit = Math.min(exit, room / step);
  }
  return enter < exit;
}

function range(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
}

function reversed(graph: CharacterGraphView): CharacterGraphView {
  return {
    ...graph,
    clusters: [...graph.clusters].reverse(),
    edges: [...graph.edges].reverse(),
    nodes: [...graph.nodes].reverse(),
  };
}

function rowSceneOf(links: readonly (readonly [string, string])[]): FocusScene {
  const memberIds = new Set([...ROW.memberIds, ...ROW.neighborMemberIds, ...links.flat()]);
  const graph = groupedGraph({ links, memberIds: [...memberIds] });
  return focusOf({ bucketId: ROW.bucketId, index: indexOf(graph) });
}

function sideOf(
  point: RelationshipGraphPoint,
  line: { end: RelationshipGraphPoint; start: RelationshipGraphPoint },
): number {
  return Math.sign(
    (line.end.x - line.start.x) * (point.y - line.start.y) -
      (line.end.y - line.start.y) * (point.x - line.start.x),
  );
}

function toGroupCluster(id: string): CharacterGraphClusterView {
  return { groupType: "family", id, kind: "group", name: id, size: 1 };
}
