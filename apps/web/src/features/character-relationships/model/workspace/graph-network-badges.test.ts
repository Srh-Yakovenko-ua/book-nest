import { describe, expect, it } from "vitest";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type { NetworkAggregateLink } from "./graph-network-index";
import type { GraphWorkspaceLayoutRestore } from "./graph-workspace-signature";

import {
  NETWORK_BADGE,
  toNetworkBadgeSpots,
  toNetworkBadgeSpotsOnce,
} from "./graph-network-badges";
import { GRAPH_NODE_BOX } from "./graph-workspace-layout";

type Rect = { maxX: number; maxY: number; minX: number; minY: number };

const ROW = new Map<string, RelationshipGraphPoint>([
  ["cluster:group:ash", { x: 0, y: 0 }],
  ["cluster:group:elm", { x: 300, y: 0 }],
  ["cluster:group:oak", { x: 600, y: 0 }],
]);

const CROSS = new Map<string, RelationshipGraphPoint>([
  ["cluster:group:ash", { x: -300, y: -150 }],
  ["cluster:group:elm", { x: 300, y: 150 }],
  ["cluster:group:oak", { x: -300, y: 150 }],
  ["cluster:group:yew", { x: 300, y: -150 }],
]);

const WIDE_ROW = new Map<string, RelationshipGraphPoint>([
  ["cluster:group:ash", { x: 0, y: 0 }],
  ["cluster:group:elm", { x: 900, y: 0 }],
  ["cluster:group:oak", { x: 1200, y: 0 }],
]);

describe("toNetworkBadgeSpots", () => {
  it("keeps the badge in the middle of a line with nothing around it", () => {
    const link = linkOf("ash", "elm", 2);

    expect(toNetworkBadgeSpots({ links: [link], positions: ROW }).get(link.id)).toBe(
      NETWORK_BADGE.middle,
    );
  });

  it("moves the badge of a line passing through another card off that card, onto its own line", () => {
    const link = linkOf("ash", "oak", 3);
    const at = toNetworkBadgeSpots({ links: [link], positions: ROW }).get(link.id) ?? -1;
    const badge = badgeRectOf({ at, link, positions: ROW });
    const passed = cardRectOf({ id: "cluster:group:elm", positions: ROW });

    expect({ isOnLine: at > 0 && at < 1, overlapsPassedCard: overlaps(badge, passed) }).toEqual({
      isOnLine: true,
      overlapsPassedCard: false,
    });
  });

  it("keeps apart the badges of two lines that cross at their middles", () => {
    const links = [linkOf("ash", "elm", 4), linkOf("oak", "yew", 4)];
    const spots = toNetworkBadgeSpots({ links, positions: CROSS });
    const [first, second] = links.map((link) =>
      badgeRectOf({ at: spots.get(link.id) ?? NETWORK_BADGE.middle, link, positions: CROSS }),
    );

    expect(first !== undefined && second !== undefined && overlaps(first, second)).toBe(false);
  });

  it("places the badges the same way whatever order the links are listed in", () => {
    const links = [linkOf("ash", "elm", 4), linkOf("oak", "yew", 4)];

    expect(toNetworkBadgeSpots({ links: [...links].reverse(), positions: CROSS })).toEqual(
      toNetworkBadgeSpots({ links, positions: CROSS }),
    );
  });

  it("leaves out a link whose end has no position", () => {
    const link = linkOf("ash", "pine", 1);

    expect(toNetworkBadgeSpots({ links: [link], positions: ROW }).has(link.id)).toBe(false);
  });
});

describe("toNetworkBadgeSpotsOnce", () => {
  it("returns the spots it already placed for the same positions", () => {
    const links = [linkOf("ash", "oak", 3)];
    const positions = new Map(ROW);

    expect(toNetworkBadgeSpotsOnce({ links, positions, restore: null })).toBe(
      toNetworkBadgeSpotsOnce({ links, positions, restore: null }),
    );
  });

  it("places the badges again for new positions", () => {
    const links = [linkOf("ash", "oak", 3)];

    expect(toNetworkBadgeSpotsOnce({ links, positions: new Map(ROW), restore: null })).not.toBe(
      toNetworkBadgeSpotsOnce({ links, positions: new Map(ROW), restore: null }),
    );
  });

  it("keeps a badge off a card the saved layout moved onto its line", () => {
    const link = linkOf("ash", "elm", 2);
    const restore = restoreWithOakAt({ x: 450, y: 0 });
    const spots = toNetworkBadgeSpotsOnce({ links: [link], positions: WIDE_ROW, restore });
    const at = spots.get(link.id) ?? -1;
    const badge = badgeRectOf({ at, link, positions: WIDE_ROW });
    const moved = cardRectOf({ id: "cluster:group:oak", positions: restore.positions });

    expect({ isOnLine: at > 0 && at < 1, overlapsMovedCard: overlaps(badge, moved) }).toEqual({
      isOnLine: true,
      overlapsMovedCard: false,
    });
  });

  it("places the badges again when the saved layout changes", () => {
    const links = [linkOf("ash", "oak", 3)];
    const positions = new Map(ROW);
    const saved = restoreWithOakAt({ x: 600, y: 300 });
    const changed = restoreWithOakAt({ x: 600, y: -300 });

    expect(toNetworkBadgeSpotsOnce({ links, positions, restore: saved })).not.toBe(
      toNetworkBadgeSpotsOnce({ links, positions, restore: changed }),
    );
  });

  it("returns the same spots for a saved layout with the same content", () => {
    const links = [linkOf("ash", "oak", 3)];
    const positions = new Map(ROW);
    const saved = restoreWithOakAt({ x: 600, y: 300 });
    const reloaded = restoreWithOakAt({ x: 600, y: 300 });

    expect(toNetworkBadgeSpotsOnce({ links, positions, restore: saved })).toBe(
      toNetworkBadgeSpotsOnce({ links, positions, restore: reloaded }),
    );
  });
});

function badgeRectOf({
  at,
  link,
  positions,
}: {
  at: number;
  link: NetworkAggregateLink;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
}): Rect {
  const source = positions.get(link.sourceId) ?? { x: 0, y: 0 };
  const target = positions.get(link.targetId) ?? { x: 0, y: 0 };
  const length = Math.hypot(target.x - source.x, target.y - source.y);
  const direction = { x: (target.x - source.x) / length, y: (target.y - source.y) / length };
  const { height, width } = GRAPH_NODE_BOX.cluster;
  const reach = Math.min(
    direction.x === 0 ? Number.POSITIVE_INFINITY : width / 2 / Math.abs(direction.x),
    direction.y === 0 ? Number.POSITIVE_INFINITY : height / 2 / Math.abs(direction.y),
  );
  const start = { x: source.x + direction.x * reach, y: source.y + direction.y * reach };
  const end = { x: target.x - direction.x * reach, y: target.y - direction.y * reach };
  const center = { x: start.x + (end.x - start.x) * at, y: start.y + (end.y - start.y) * at };
  return rectOf({ center, size: NETWORK_BADGE.box });
}

function cardRectOf({
  id,
  positions,
}: {
  id: string;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
}): Rect {
  return rectOf({ center: positions.get(id) ?? { x: 0, y: 0 }, size: GRAPH_NODE_BOX.cluster });
}

function linkOf(source: string, target: string, pairCount: number): NetworkAggregateLink {
  return {
    connectionIds: [],
    edgeCount: pairCount,
    id: `aggregate:${source}:${target}`,
    pairCount,
    sourceId: `cluster:group:${source}`,
    targetId: `cluster:group:${target}`,
  };
}

function overlaps(left: Rect, right: Rect): boolean {
  return (
    left.minX < right.maxX &&
    right.minX < left.maxX &&
    left.minY < right.maxY &&
    right.minY < left.maxY
  );
}

function rectOf({
  center,
  size,
}: {
  center: RelationshipGraphPoint;
  size: { height: number; width: number };
}): Rect {
  return {
    maxX: center.x + size.width / 2,
    maxY: center.y + size.height / 2,
    minX: center.x - size.width / 2,
    minY: center.y - size.height / 2,
  };
}

function restoreWithOakAt(point: RelationshipGraphPoint): GraphWorkspaceLayoutRestore {
  return { positions: new Map([["cluster:group:oak", point]]), viewport: null };
}
