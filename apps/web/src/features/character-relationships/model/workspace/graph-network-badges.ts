import type { Nullable } from "@app/shared";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type { NetworkAggregateLink } from "./graph-network-index";
import type { GraphWorkspacePositions } from "./graph-workspace-layout";
import type { GraphWorkspaceLayoutRestore } from "./graph-workspace-signature";

import { isNetworkClusterId } from "./graph-network-index";
import { GRAPH_NODE_BOX } from "./graph-workspace-layout";
import { withRestoredPositions } from "./graph-workspace-signature";

export const NETWORK_BADGE = {
  badgeWeight: 2,
  box: { height: 24, width: 32 },
  middle: 0.5,
  step: 12,
} as const;

type BadgeRect = { maxX: number; maxY: number; minX: number; minY: number };

type BadgeSpot = { at: number; rect: BadgeRect };

type CachedBadgeSpots = { restoredKey: string; spots: ReadonlyMap<string, number> };

type CardSize = { height: number; width: number };

type ScoredSpot = BadgeSpot & { covered: number };

const spotsByPositions = new WeakMap<GraphWorkspacePositions, CachedBadgeSpots>();

export function toNetworkBadgeSpots({
  links,
  positions,
}: {
  links: readonly NetworkAggregateLink[];
  positions: GraphWorkspacePositions;
}): Map<string, number> {
  const cards = [...positions].map(([id, center]) => toRect({ center, size: boxOf(id) }));
  const placed: BadgeRect[] = [];
  const spots = new Map<string, number>();
  const order = [...links].sort(
    (left, right) => right.pairCount - left.pairCount || left.id.localeCompare(right.id),
  );
  for (const link of order) {
    const source = positions.get(link.sourceId);
    const target = positions.get(link.targetId);
    if (source === undefined || target === undefined) continue;
    const spot = findBadgeSpot({
      cards,
      placed,
      segment: toVisibleSegment({ link, source, target }),
    });
    if (spot === null) continue;
    spots.set(link.id, spot.at);
    placed.push(spot.rect);
  }
  return spots;
}

export function toNetworkBadgeSpotsOnce({
  links,
  positions,
  restore,
}: {
  links: readonly NetworkAggregateLink[];
  positions: GraphWorkspacePositions;
  restore: Nullable<GraphWorkspaceLayoutRestore>;
}): ReadonlyMap<string, number> {
  const restoredKey = toRestoredKey(restore);
  const cached = spotsByPositions.get(positions);
  if (cached !== undefined && cached.restoredKey === restoredKey) return cached.spots;
  const spots = toNetworkBadgeSpots({
    links,
    positions: restore === null ? positions : withRestoredPositions({ positions, restore }),
  });
  spotsByPositions.set(positions, { restoredKey, spots });
  return spots;
}

function boxOf(id: string): CardSize {
  return isNetworkClusterId(id) ? GRAPH_NODE_BOX.cluster : GRAPH_NODE_BOX.character;
}

function findBadgeSpot({
  cards,
  placed,
  segment,
}: {
  cards: readonly BadgeRect[];
  placed: readonly BadgeRect[];
  segment: { end: RelationshipGraphPoint; start: RelationshipGraphPoint };
}): Nullable<BadgeSpot> {
  const { end, start } = segment;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length === 0) return null;
  const rectAt = (at: number) =>
    toRect({
      center: { x: start.x + (end.x - start.x) * at, y: start.y + (end.y - start.y) * at },
      size: NETWORK_BADGE.box,
    });
  const step = NETWORK_BADGE.step / length;
  let best: Nullable<ScoredSpot> = null;
  for (let offset = 0; offset <= NETWORK_BADGE.middle; offset += step) {
    const { middle } = NETWORK_BADGE;
    for (const at of offset === 0 ? [middle] : [middle - offset, middle + offset]) {
      const rect = rectAt(at);
      const coveredBy = (others: readonly BadgeRect[]) =>
        others.reduce((sum, other) => sum + toOverlapArea(rect, other), 0);
      const covered = coveredBy(cards) + NETWORK_BADGE.badgeWeight * coveredBy(placed);
      if (covered === 0) return { at, rect };
      if (best === null || covered < best.covered) best = { at, covered, rect };
    }
  }
  return best;
}

function toBoundaryDistance({
  direction,
  size,
}: {
  direction: RelationshipGraphPoint;
  size: CardSize;
}): number {
  const reachX =
    direction.x === 0 ? Number.POSITIVE_INFINITY : size.width / 2 / Math.abs(direction.x);
  const reachY =
    direction.y === 0 ? Number.POSITIVE_INFINITY : size.height / 2 / Math.abs(direction.y);
  return Math.min(reachX, reachY);
}

function toOverlapArea(left: BadgeRect, right: BadgeRect): number {
  const width = Math.min(left.maxX, right.maxX) - Math.max(left.minX, right.minX);
  const height = Math.min(left.maxY, right.maxY) - Math.max(left.minY, right.minY);
  return width > 0 && height > 0 ? width * height : 0;
}

function toRect({ center, size }: { center: RelationshipGraphPoint; size: CardSize }): BadgeRect {
  return {
    maxX: center.x + size.width / 2,
    maxY: center.y + size.height / 2,
    minX: center.x - size.width / 2,
    minY: center.y - size.height / 2,
  };
}

function toRestoredKey(restore: Nullable<GraphWorkspaceLayoutRestore>): string {
  if (restore === null) return "";
  return JSON.stringify([...restore.positions].map(([id, { x, y }]) => [id, x, y]));
}

function toVisibleSegment({
  link,
  source,
  target,
}: {
  link: NetworkAggregateLink;
  source: RelationshipGraphPoint;
  target: RelationshipGraphPoint;
}): { end: RelationshipGraphPoint; start: RelationshipGraphPoint } {
  const distance = Math.hypot(target.x - source.x, target.y - source.y);
  if (distance === 0) return { end: target, start: source };
  const direction = { x: (target.x - source.x) / distance, y: (target.y - source.y) / distance };
  const fromSource = toBoundaryDistance({ direction, size: boxOf(link.sourceId) });
  const fromTarget = toBoundaryDistance({ direction, size: boxOf(link.targetId) });
  return {
    end: { x: target.x - direction.x * fromTarget, y: target.y - direction.y * fromTarget },
    start: { x: source.x + direction.x * fromSource, y: source.y + direction.y * fromSource },
  };
}
