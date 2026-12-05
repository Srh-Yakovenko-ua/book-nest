import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type { NetworkAggregateLink, NetworkBucket } from "./graph-network-index";
import type { NetworkScene } from "./graph-network-scene";
import type { GraphWorkspacePositions } from "./graph-workspace-layout";

import { GRAPH_NODE_BOX } from "./graph-workspace-layout";

export const NETWORK_LAYOUT = {
  avoidance: { crossingReach: 1, maxNodes: 48, occlusionMargin: 8, occlusionReach: 3 },
  firstAngle: -Math.PI / 2,
  focus: {
    angleStep: Math.PI / 12,
    maxAngleOffset: Math.PI / 2,
    memberGap: 32,
    neighborClearance: 96,
    neighborGap: 24,
    unlinkedAspect: 1.5,
    verticalCost: 1,
    zoneHeader: 48,
    zonePadding: 32,
  },
  originPull: 0.25,
  overview: { bucketGap: 64, unlinkedAspect: 2, verticalCost: 2 },
  revision: "network-8",
  tolerance: 1e-6,
} as const;

export type NetworkLayoutBounds = { maxX: number; maxY: number; minX: number; minY: number };

type Avoidance = { kind: "avoid"; obstacle: CellSize } | { kind: "ignore" };

type BlockInput = {
  aspect: number;
  box: CellSize;
  cellSize: CellSize;
  ids: readonly string[];
  rankOf: (id: string) => number;
  verticalCost: number;
  weights: WeightMap;
};

type CellSize = { height: number; width: number };

type CompactionContext = {
  clusterObstacle: CellSize;
  linkedById: WeightMap;
  memberObstacle: CellSize;
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  neighborPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  neighborSpacing: CellSize;
};

type ConflictedSpot = { conflicts: SpotConflicts; cost: number; point: RelationshipGraphPoint };

type FocusScene = Extract<NetworkScene, { kind: "focus" }>;

type GridCell = { column: number; row: number };

type LinkSegment = Segment & { targetId: string };

type OverviewScene = Extract<NetworkScene, { kind: "overview" }>;

type RingNeighbor = {
  desired: number;
  id: string;
  linked: ReadonlyMap<string, number>;
  point: RelationshipGraphPoint;
};

type ScoredCell = { cell: GridCell; score: number };

type Segment = { end: RelationshipGraphPoint; start: RelationshipGraphPoint };

type SpotConflicts = { crossings: number; nearMisses: number };

type WeightedPair = { leftId: string; rightId: string; weight: number };

type WeightMap = ReadonlyMap<string, ReadonlyMap<string, number>>;

export function layoutNetworkScene(scene: NetworkScene): GraphWorkspacePositions {
  switch (scene.kind) {
    case "focus":
      return layoutFocusScene(scene);
    case "overview":
      return layoutOverviewScene(scene);
    default:
      return assertNever(scene);
  }
}

export function toNetworkMemberZone(
  points: readonly RelationshipGraphPoint[],
): Nullable<NetworkLayoutBounds> {
  if (points.length === 0) return null;
  return toNetworkZoneBounds(toBounds({ box: GRAPH_NODE_BOX.character, points }));
}

export function toNetworkZoneBounds(members: NetworkLayoutBounds): NetworkLayoutBounds {
  const { zoneHeader, zonePadding } = NETWORK_LAYOUT.focus;
  return {
    maxX: members.maxX + zonePadding,
    maxY: members.maxY + zonePadding,
    minX: members.minX - zonePadding,
    minY: members.minY - zonePadding - zoneHeader,
  };
}

function blocksNeighborLink({
  context,
  id,
  point,
}: {
  context: CompactionContext;
  id: string;
  point: RelationshipGraphPoint;
}): boolean {
  for (const [otherId, other] of context.neighborPositions) {
    if (otherId === id) continue;
    for (const memberId of context.linkedById.get(otherId)?.keys() ?? []) {
      const member = context.memberPositions.get(memberId);
      if (member === undefined) continue;
      const segment = { end: member, start: other };
      if (segmentCrossesBox({ box: context.clusterObstacle, center: point, segment })) return true;
    }
  }
  return false;
}

function chooseCell({
  candidates,
  cellSize,
  penaltyOf,
  positions,
  verticalCost,
  weights,
}: {
  candidates: Iterable<GridCell>;
  cellSize: CellSize;
  penaltyOf: (point: RelationshipGraphPoint) => number;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
  verticalCost: number;
  weights: ReadonlyMap<string, number>;
}): Nullable<GridCell> {
  let best: Nullable<ScoredCell> = null;
  for (const cell of candidates) {
    const point = toPoint({ cell, cellSize });
    let score = NETWORK_LAYOUT.originPull * Math.hypot(point.x, point.y * verticalCost);
    for (const [otherId, weight] of weights) {
      const other = positions.get(otherId);
      if (other === undefined) continue;
      score += weight * Math.hypot(point.x - other.x, (point.y - other.y) * verticalCost);
    }
    const scored = { cell, score: score + penaltyOf(point) };
    if (best === null || isBetterCell({ candidate: scored, current: best })) best = scored;
  }
  return best === null ? null : best.cell;
}

function compactNeighbors({
  bounds,
  center,
  memberPositions,
  radius,
  ring,
}: {
  bounds: NetworkLayoutBounds;
  center: RelationshipGraphPoint;
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  radius: number;
  ring: readonly RingNeighbor[];
}): Map<string, RelationshipGraphPoint> {
  const { neighborClearance, neighborGap } = NETWORK_LAYOUT.focus;
  const { occlusionMargin } = NETWORK_LAYOUT.avoidance;
  const neighborPositions = new Map(ring.map((neighbor) => [neighbor.id, neighbor.point]));
  const context: CompactionContext = {
    clusterObstacle: toCellSize({ box: GRAPH_NODE_BOX.cluster, gap: 2 * occlusionMargin }),
    linkedById: new Map(ring.map((neighbor) => [neighbor.id, neighbor.linked])),
    memberObstacle: toCellSize({ box: GRAPH_NODE_BOX.character, gap: 2 * occlusionMargin }),
    memberPositions,
    neighborPositions,
    neighborSpacing: toCellSize({ box: GRAPH_NODE_BOX.cluster, gap: neighborGap }),
  };
  const reach = {
    x: (bounds.maxX - bounds.minX + GRAPH_NODE_BOX.cluster.width) / 2 + neighborClearance,
    y: (bounds.maxY - bounds.minY + GRAPH_NODE_BOX.cluster.height) / 2 + neighborClearance,
  };
  const order = [...ring].sort(
    (left, right) =>
      toPairTotal(right.linked) - toPairTotal(left.linked) || left.id.localeCompare(right.id),
  );
  for (const neighbor of order) {
    const spot = findCompactSpot({ center, context, neighbor, radius, reach });
    if (spot !== null) neighborPositions.set(neighbor.id, spot);
  }
  return neighborPositions;
}

function countCrossings({
  links,
  segments,
}: {
  links: readonly Segment[];
  segments: readonly Segment[];
}): number {
  let count = 0;
  for (const link of links) {
    for (const segment of segments) {
      if (segmentsCross({ left: link, right: segment })) count += 1;
    }
  }
  return count;
}

function countOcclusions({
  links,
  obstacle,
  point,
  positions,
  segments,
}: {
  links: readonly LinkSegment[];
  obstacle: CellSize;
  point: RelationshipGraphPoint;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
  segments: readonly Segment[];
}): number {
  let count = 0;
  for (const segment of segments) {
    if (segmentCrossesBox({ box: obstacle, center: point, segment })) count += 1;
  }
  for (const link of links) {
    if (isLinkObstructed({ link, obstacle, positions })) count += 1;
  }
  return count;
}

function countSpotConflicts({
  context,
  id,
  limit,
  linked,
  obstacles,
  point,
}: {
  context: CompactionContext;
  id: string;
  limit: number;
  linked: ReadonlyMap<string, number>;
  obstacles: { cluster: CellSize; member: CellSize };
  point: RelationshipGraphPoint;
}): number {
  const { linkedById, memberPositions, neighborPositions } = context;
  let conflicts = 0;
  const crossesNeighbor = (segment: Segment) =>
    [...neighborPositions].some(
      ([otherId, other]) =>
        otherId !== id && segmentCrossesBox({ box: obstacles.cluster, center: other, segment }),
    );
  for (const link of toLinkSegments({ point, positions: memberPositions, weights: linked })) {
    const isBlocked =
      isLinkObstructed({ link, obstacle: obstacles.member, positions: memberPositions }) ||
      crossesNeighbor(link);
    if (isBlocked) conflicts += 1;
    if (conflicts > limit) return conflicts;
  }
  for (const [otherId, other] of neighborPositions) {
    if (otherId === id) continue;
    for (const memberId of linkedById.get(otherId)?.keys() ?? []) {
      const member = memberPositions.get(memberId);
      if (member === undefined) continue;
      const segment = { end: member, start: other };
      if (segmentCrossesBox({ box: obstacles.cluster, center: point, segment })) conflicts += 1;
      if (conflicts > limit) return conflicts;
    }
  }
  return conflicts;
}

function crowdsNeighbor({
  context,
  id,
  point,
}: {
  context: CompactionContext;
  id: string;
  point: RelationshipGraphPoint;
}): boolean {
  const { neighborSpacing } = context;
  for (const [otherId, other] of context.neighborPositions) {
    if (otherId === id) continue;
    const overlapsX = Math.abs(other.x - point.x) < neighborSpacing.width;
    if (overlapsX && Math.abs(other.y - point.y) < neighborSpacing.height) return true;
  }
  return false;
}

function findClearSpot({
  angle,
  center,
  isClear,
  radius,
  reach,
}: {
  angle: number;
  center: RelationshipGraphPoint;
  isClear: (point: RelationshipGraphPoint) => boolean;
  radius: number;
  reach: { x: number; y: number };
}): Nullable<RelationshipGraphPoint> {
  const limit = radius - NETWORK_LAYOUT.tolerance;
  const step = NETWORK_LAYOUT.focus.neighborGap;
  for (let distance = toClearanceDistance({ angle, reach }); distance < limit; distance += step) {
    const point = toRingPoint({ angle, center, radius: distance });
    if (isClear(point)) return point;
  }
  const outer = toRingPoint({ angle, center, radius });
  return isClear(outer) ? outer : null;
}

function findCompactSpot({
  center,
  context,
  neighbor,
  radius,
  reach,
}: {
  center: RelationshipGraphPoint;
  context: CompactionContext;
  neighbor: RingNeighbor;
  radius: number;
  reach: { x: number; y: number };
}): Nullable<RelationshipGraphPoint> {
  const { id, linked } = neighbor;
  const { memberPositions } = context;
  const isClear = (point: RelationshipGraphPoint) =>
    !crowdsNeighbor({ context, id, point }) &&
    !hasBlockedLink({ context, id, linked, point }) &&
    !blocksNeighborLink({ context, id, point });
  const ringCost = toLinkCost({ linked, memberPositions, point: neighbor.point });
  let best: Nullable<RelationshipGraphPoint> = null;
  let bestCost = ringCost;
  for (const angle of toCandidateAngles(neighbor.desired)) {
    const spot = findClearSpot({ angle, center, isClear, radius, reach });
    if (spot === null) continue;
    const cost = toLinkCost({ linked, memberPositions, point: spot });
    if (cost >= bestCost - NETWORK_LAYOUT.tolerance) continue;
    best = spot;
    bestCost = cost;
  }
  const isLargeGroup = memberPositions.size > NETWORK_LAYOUT.avoidance.maxNodes;
  if (best !== null || isLargeGroup || isClear(neighbor.point)) return best;
  return findLeastConflictedSpot({ center, context, neighbor, radius, reach, ringCost });
}

function findLeastConflictedSpot({
  center,
  context,
  neighbor,
  radius,
  reach,
  ringCost,
}: {
  center: RelationshipGraphPoint;
  context: CompactionContext;
  neighbor: RingNeighbor;
  radius: number;
  reach: { x: number; y: number };
  ringCost: number;
}): Nullable<RelationshipGraphPoint> {
  const { id, linked } = neighbor;
  const { memberPositions } = context;
  const step = NETWORK_LAYOUT.focus.neighborGap;
  const limit = radius - NETWORK_LAYOUT.tolerance;
  let best: Nullable<ConflictedSpot> = null;
  let bound = toSpotConflicts({ context, id, linked, point: neighbor.point });
  for (const angle of toCandidateAngles(neighbor.desired)) {
    for (let distance = toClearanceDistance({ angle, reach }); distance < limit; distance += step) {
      const point = toRingPoint({ angle, center, radius: distance });
      if (crowdsNeighbor({ context, id, point })) continue;
      const conflicts = toBoundedSpotConflicts({ bound, context, id, linked, point });
      if (conflicts === null) continue;
      const cost = toLinkCost({ linked, memberPositions, point });
      if (cost >= ringCost - NETWORK_LAYOUT.tolerance) continue;
      const candidate = { conflicts, cost, point };
      if (best === null || isLessConflicted({ candidate, current: best })) {
        best = candidate;
        bound = conflicts;
      }
    }
  }
  return best === null ? null : best.point;
}

function hasBlockedLink({
  context,
  id,
  linked,
  point,
}: {
  context: CompactionContext;
  id: string;
  linked: ReadonlyMap<string, number>;
  point: RelationshipGraphPoint;
}): boolean {
  const { clusterObstacle, memberObstacle, memberPositions, neighborPositions } = context;
  for (const link of toLinkSegments({ point, positions: memberPositions, weights: linked })) {
    if (isLinkObstructed({ link, obstacle: memberObstacle, positions: memberPositions })) {
      return true;
    }
    for (const [otherId, other] of neighborPositions) {
      if (otherId === id) continue;
      if (segmentCrossesBox({ box: clusterObstacle, center: other, segment: link })) return true;
    }
  }
  return false;
}

function isBetterCell({
  candidate,
  current,
}: {
  candidate: ScoredCell;
  current: ScoredCell;
}): boolean {
  const delta = candidate.score - current.score;
  if (Math.abs(delta) > NETWORK_LAYOUT.tolerance) return delta < 0;
  if (candidate.cell.row !== current.cell.row) return candidate.cell.row < current.cell.row;
  return candidate.cell.column < current.cell.column;
}

function isLessConflicted({
  candidate,
  current,
}: {
  candidate: ConflictedSpot;
  current: ConflictedSpot;
}): boolean {
  const { crossings, nearMisses } = candidate.conflicts;
  if (crossings !== current.conflicts.crossings) return crossings < current.conflicts.crossings;
  if (nearMisses !== current.conflicts.nearMisses) return nearMisses < current.conflicts.nearMisses;
  return candidate.cost < current.cost - NETWORK_LAYOUT.tolerance;
}

function isLinkObstructed({
  link,
  obstacle,
  positions,
}: {
  link: LinkSegment;
  obstacle: CellSize;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
}): boolean {
  for (const [id, center] of positions) {
    if (id !== link.targetId && segmentCrossesBox({ box: obstacle, center, segment: link })) {
      return true;
    }
  }
  return false;
}

function layoutBlock({
  aspect,
  box,
  cellSize,
  ids,
  rankOf,
  verticalCost,
  weights,
}: BlockInput): Map<string, RelationshipGraphPoint> {
  const linkedIds = ids.filter((id) => weights.has(id));
  const { maxNodes, occlusionMargin } = NETWORK_LAYOUT.avoidance;
  const linked = placeOnGrid({
    avoidance:
      linkedIds.length > maxNodes
        ? { kind: "ignore" }
        : { kind: "avoid", obstacle: toCellSize({ box, gap: 2 * occlusionMargin }) },
    cellSize,
    ids: toPlacementOrder({ ids: linkedIds, rankOf, weights }),
    verticalCost,
    weights,
  });
  const unlinked = placeUnlinked({
    aspect,
    cellSize,
    ids: ids.filter((id) => !weights.has(id)),
    placed: linked,
  });
  return new Map([...linked, ...unlinked]);
}

function layoutFocusScene(scene: FocusScene): GraphWorkspacePositions {
  const rankById = new Map(
    scene.memberIds.map((id, position) => [id, scene.memberIds.length - position]),
  );
  const memberPositions = layoutBlock({
    aspect: NETWORK_LAYOUT.focus.unlinkedAspect,
    box: GRAPH_NODE_BOX.character,
    cellSize: toCellSize({ box: GRAPH_NODE_BOX.character, gap: NETWORK_LAYOUT.focus.memberGap }),
    ids: scene.memberIds,
    rankOf: (id) => rankById.get(id) ?? 0,
    verticalCost: NETWORK_LAYOUT.focus.verticalCost,
    weights: toWeightMap(
      scene.connections.map((connection) => ({
        leftId: connection.sourceId,
        rightId: connection.targetId,
        weight: 1,
      })),
    ),
  });
  const neighborPositions = placeNeighborRing({
    links: scene.links,
    memberPositions,
    neighbors: scene.neighbors,
  });
  return new Map([...memberPositions, ...neighborPositions]);
}

function layoutOverviewScene(scene: OverviewScene): GraphWorkspacePositions {
  const sizeById = new Map(scene.buckets.map((bucket) => [bucket.id, bucket.memberIds.length]));
  return layoutBlock({
    aspect: NETWORK_LAYOUT.overview.unlinkedAspect,
    box: GRAPH_NODE_BOX.cluster,
    cellSize: toCellSize({ box: GRAPH_NODE_BOX.cluster, gap: NETWORK_LAYOUT.overview.bucketGap }),
    ids: scene.buckets.map((bucket) => bucket.id),
    rankOf: (id) => sizeById.get(id) ?? 0,
    verticalCost: NETWORK_LAYOUT.overview.verticalCost,
    weights: toWeightMap(
      scene.links.map((link) => ({
        leftId: link.sourceId,
        rightId: link.targetId,
        weight: link.pairCount,
      })),
    ),
  });
}

function normalizeAngle(angle: number): number {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}

function orientationOf({
  point,
  segment,
}: {
  point: RelationshipGraphPoint;
  segment: Segment;
}): number {
  const { end, start } = segment;
  return (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
}

function pickStrongest({
  candidates,
  rankOf,
  scoreOf,
}: {
  candidates: Iterable<string>;
  rankOf: (id: string) => number;
  scoreOf: (id: string) => number;
}): Nullable<string> {
  const isStronger = (id: string, than: string) =>
    (scoreOf(id) - scoreOf(than) || rankOf(id) - rankOf(than) || than.localeCompare(id)) > 0;
  let best: Nullable<string> = null;
  for (const id of candidates) {
    if (best === null || isStronger(id, best)) best = id;
  }
  return best;
}

function placeNeighborRing({
  links,
  memberPositions,
  neighbors,
}: {
  links: readonly NetworkAggregateLink[];
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  neighbors: readonly NetworkBucket[];
}): Map<string, RelationshipGraphPoint> {
  if (neighbors.length === 0) return new Map();
  const bounds = toBounds({ box: GRAPH_NODE_BOX.character, points: [...memberPositions.values()] });
  const center = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
  const clusterDiagonal = Math.hypot(GRAPH_NODE_BOX.cluster.width, GRAPH_NODE_BOX.cluster.height);
  const chord = clusterDiagonal + NETWORK_LAYOUT.focus.neighborGap;
  const radius = Math.max(
    Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 +
      clusterDiagonal / 2 +
      NETWORK_LAYOUT.focus.neighborClearance,
    neighbors.length > 1 ? chord / (2 * Math.sin(Math.PI / neighbors.length)) : 0,
  );
  const weights = toWeightMap(
    links.map((link) => ({
      leftId: link.sourceId,
      rightId: link.targetId,
      weight: link.pairCount,
    })),
  );
  const ring = neighbors
    .map((neighbor, index) => {
      const linked = weights.get(neighbor.id) ?? new Map<string, number>();
      const desired =
        toDesiredAngle({ center, linked, memberPositions }) ??
        normalizeAngle(NETWORK_LAYOUT.firstAngle + (2 * Math.PI * index) / neighbors.length);
      return {
        angle: toClearAngle({ center, desired, linked, memberPositions, radius }),
        desired,
        id: neighbor.id,
        linked,
      };
    })
    .sort((left, right) => left.angle - right.angle || left.id.localeCompare(right.id));
  const angles = spreadRing({
    angles: ring.map((entry) => entry.angle),
    minStep: 2 * Math.asin(Math.min(1, chord / (2 * radius))),
  });
  return compactNeighbors({
    bounds,
    center,
    memberPositions,
    radius,
    ring: ring.map((entry, index) => ({
      desired: entry.desired,
      id: entry.id,
      linked: entry.linked,
      point: toRingPoint({ angle: angles[index] ?? entry.angle, center, radius }),
    })),
  });
}

function placeOnGrid({
  avoidance,
  cellSize,
  ids,
  verticalCost,
  weights,
}: {
  avoidance: Avoidance;
  cellSize: CellSize;
  ids: readonly string[];
  verticalCost: number;
  weights: WeightMap;
}): Map<string, RelationshipGraphPoint> {
  const origin: GridCell = { column: 0, row: 0 };
  const positions = new Map<string, RelationshipGraphPoint>();
  const occupied = new Set<string>();
  const frontier = new Map<string, GridCell>([[toCellKey(origin), origin]]);
  const segments: Segment[] = [];
  for (const id of ids) {
    const linkWeights = weights.get(id) ?? new Map<string, number>();
    const cell = chooseCell({
      candidates: frontier.values(),
      cellSize,
      penaltyOf: toAvoidancePenalty({
        avoidance,
        cellSize,
        positions,
        segments,
        weights: linkWeights,
      }),
      positions,
      verticalCost,
      weights: linkWeights,
    });
    if (cell === null) continue;
    const key = toCellKey(cell);
    const point = toPoint({ cell, cellSize });
    frontier.delete(key);
    occupied.add(key);
    segments.push(...toLinkSegments({ point, positions, weights: linkWeights }));
    positions.set(id, point);
    for (const neighbor of toNeighborCells(cell)) {
      const neighborKey = toCellKey(neighbor);
      if (!occupied.has(neighborKey)) frontier.set(neighborKey, neighbor);
    }
  }
  return positions;
}

function placeUnlinked({
  aspect,
  cellSize,
  ids,
  placed,
}: {
  aspect: number;
  cellSize: CellSize;
  ids: readonly string[];
  placed: ReadonlyMap<string, RelationshipGraphPoint>;
}): Map<string, RelationshipGraphPoint> {
  if (ids.length === 0) return new Map();
  const points = [...placed.values()];
  const centers = toBounds({ box: { height: 0, width: 0 }, points });
  const placedColumns =
    points.length === 0 ? 0 : Math.round((centers.maxX - centers.minX) / cellSize.width) + 1;
  const columns = Math.min(
    ids.length,
    Math.max(placedColumns, Math.ceil(Math.sqrt(ids.length * aspect))),
  );
  const centerX = (centers.minX + centers.maxX) / 2;
  const top = points.length === 0 ? 0 : centers.maxY + cellSize.height;
  return new Map(
    ids.map((id, position): [string, RelationshipGraphPoint] => [
      id,
      {
        x: centerX + ((position % columns) - (columns - 1) / 2) * cellSize.width,
        y: top + Math.floor(position / columns) * cellSize.height,
      },
    ]),
  );
}

function segmentCrossesBox({
  box,
  center,
  segment,
}: {
  box: CellSize;
  center: RelationshipGraphPoint;
  segment: Segment;
}): boolean {
  const { end, start } = segment;
  const halfWidth = box.width / 2;
  const halfHeight = box.height / 2;
  if (Math.max(start.x, end.x) < center.x - halfWidth) return false;
  if (Math.min(start.x, end.x) > center.x + halfWidth) return false;
  if (Math.max(start.y, end.y) < center.y - halfHeight) return false;
  if (Math.min(start.y, end.y) > center.y + halfHeight) return false;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const offset = Math.abs(dx * (center.y - start.y) - dy * (center.x - start.x));
  return offset <= halfWidth * Math.abs(dy) + halfHeight * Math.abs(dx);
}

function segmentsCross({ left, right }: { left: Segment; right: Segment }): boolean {
  return straddles({ points: left, segment: right }) && straddles({ points: right, segment: left });
}

function spreadRing({ angles, minStep }: { angles: readonly number[]; minStep: number }): number[] {
  const spread = [...angles];
  for (let index = 1; index < spread.length; index += 1) {
    const previous = spread[index - 1] ?? 0;
    const current = spread[index] ?? 0;
    if (current - previous < minStep) spread[index] = previous + minStep;
  }
  const first = spread[0] ?? 0;
  const last = spread[spread.length - 1] ?? first;
  const fitsOneTurn = last - first <= 2 * Math.PI - minStep + NETWORK_LAYOUT.tolerance;
  if (spread.length < 2 || fitsOneTurn) return spread;
  return spread.map((_, index) => first + (2 * Math.PI * index) / spread.length);
}

function straddles({ points, segment }: { points: Segment; segment: Segment }): boolean {
  const { tolerance } = NETWORK_LAYOUT;
  const before = orientationOf({ point: points.start, segment });
  const after = orientationOf({ point: points.end, segment });
  return (before > tolerance && after < -tolerance) || (before < -tolerance && after > tolerance);
}

function toAvoidancePenalty({
  avoidance,
  cellSize,
  positions,
  segments,
  weights,
}: {
  avoidance: Avoidance;
  cellSize: CellSize;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
  segments: readonly Segment[];
  weights: ReadonlyMap<string, number>;
}): (point: RelationshipGraphPoint) => number {
  if (avoidance.kind === "ignore") return () => 0;
  const { obstacle } = avoidance;
  const { crossingReach, occlusionReach } = NETWORK_LAYOUT.avoidance;
  let pull = NETWORK_LAYOUT.originPull;
  for (const [otherId, weight] of weights) {
    if (positions.has(otherId)) pull += weight;
  }
  const unit = Math.hypot(cellSize.width, cellSize.height) * pull;
  return (point) => {
    const links = toLinkSegments({ point, positions, weights });
    const occlusions = countOcclusions({ links, obstacle, point, positions, segments });
    const crossings = countCrossings({ links, segments });
    return unit * (occlusionReach * occlusions + crossingReach * crossings);
  };
}

function toBoundedSpotConflicts({
  bound,
  context,
  id,
  linked,
  point,
}: {
  bound: SpotConflicts;
  context: CompactionContext;
  id: string;
  linked: ReadonlyMap<string, number>;
  point: RelationshipGraphPoint;
}): Nullable<SpotConflicts> {
  const input = { context, id, linked, point };
  const obstacles = toConflictObstacles(context);
  const crossings = countSpotConflicts({
    ...input,
    limit: bound.crossings,
    obstacles: obstacles.crossings,
  });
  if (crossings > bound.crossings) return null;
  const nearMisses = countSpotConflicts({
    ...input,
    limit: crossings < bound.crossings ? Number.POSITIVE_INFINITY : bound.nearMisses,
    obstacles: obstacles.nearMisses,
  });
  if (crossings === bound.crossings && nearMisses > bound.nearMisses) return null;
  return { crossings, nearMisses };
}

function toBounds({
  box,
  points,
}: {
  box: CellSize;
  points: readonly RelationshipGraphPoint[];
}): NetworkLayoutBounds {
  if (points.length === 0) return { maxX: 0, maxY: 0, minX: 0, minY: 0 };
  return {
    maxX: Math.max(...points.map((point) => point.x)) + box.width / 2,
    maxY: Math.max(...points.map((point) => point.y)) + box.height / 2,
    minX: Math.min(...points.map((point) => point.x)) - box.width / 2,
    minY: Math.min(...points.map((point) => point.y)) - box.height / 2,
  };
}

function toCandidateAngles(desired: number): number[] {
  const { angleStep, maxAngleOffset } = NETWORK_LAYOUT.focus;
  const stepCount = Math.round(maxAngleOffset / angleStep);
  const candidates = [desired];
  for (let step = 1; step <= stepCount; step += 1) {
    const offset = step * angleStep;
    candidates.push(normalizeAngle(desired + offset), normalizeAngle(desired - offset));
  }
  return candidates;
}

function toCellKey(cell: GridCell): string {
  return `${cell.column}:${cell.row}`;
}

function toCellSize({ box, gap }: { box: CellSize; gap: number }): CellSize {
  return { height: box.height + gap, width: box.width + gap };
}

function toClearanceDistance({
  angle,
  reach,
}: {
  angle: number;
  reach: { x: number; y: number };
}): number {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const alongX = cos <= NETWORK_LAYOUT.tolerance ? Number.POSITIVE_INFINITY : reach.x / cos;
  const alongY = sin <= NETWORK_LAYOUT.tolerance ? Number.POSITIVE_INFINITY : reach.y / sin;
  return Math.min(alongX, alongY);
}

function toClearAngle({
  center,
  desired,
  linked,
  memberPositions,
  radius,
}: {
  center: RelationshipGraphPoint;
  desired: number;
  linked: ReadonlyMap<string, number>;
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  radius: number;
}): number {
  let best = { angle: desired, crossings: Number.POSITIVE_INFINITY };
  for (const angle of toCandidateAngles(desired)) {
    const links = toLinkSegments({
      point: toRingPoint({ angle, center, radius }),
      positions: memberPositions,
      weights: linked,
    });
    const crossings = links.filter((link) =>
      isLinkObstructed({ link, obstacle: GRAPH_NODE_BOX.character, positions: memberPositions }),
    ).length;
    if (crossings === 0) return angle;
    if (crossings < best.crossings) best = { angle, crossings };
  }
  return best.angle;
}

function toConflictObstacles(
  context: CompactionContext,
): Record<keyof SpotConflicts, { cluster: CellSize; member: CellSize }> {
  return {
    crossings: { cluster: GRAPH_NODE_BOX.cluster, member: GRAPH_NODE_BOX.character },
    nearMisses: { cluster: context.clusterObstacle, member: context.memberObstacle },
  };
}

function toDesiredAngle({
  center,
  linked,
  memberPositions,
}: {
  center: RelationshipGraphPoint;
  linked: ReadonlyMap<string, number>;
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
}): Nullable<number> {
  const vector = { x: 0, y: 0 };
  for (const [memberId, pairCount] of linked) {
    const member = memberPositions.get(memberId);
    if (member === undefined) continue;
    const dx = member.x - center.x;
    const dy = member.y - center.y;
    const length = Math.hypot(dx, dy);
    if (length <= NETWORK_LAYOUT.tolerance) continue;
    vector.x += (pairCount * dx) / length;
    vector.y += (pairCount * dy) / length;
  }
  if (Math.hypot(vector.x, vector.y) <= NETWORK_LAYOUT.tolerance) return null;
  return normalizeAngle(Math.atan2(vector.y, vector.x));
}

function toLinkCost({
  linked,
  memberPositions,
  point,
}: {
  linked: ReadonlyMap<string, number>;
  memberPositions: ReadonlyMap<string, RelationshipGraphPoint>;
  point: RelationshipGraphPoint;
}): number {
  let cost = 0;
  for (const [memberId, pairCount] of linked) {
    const member = memberPositions.get(memberId);
    if (member !== undefined)
      cost += pairCount * Math.hypot(member.x - point.x, member.y - point.y);
  }
  return cost;
}

function toLinkSegments({
  point,
  positions,
  weights,
}: {
  point: RelationshipGraphPoint;
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
  weights: ReadonlyMap<string, number>;
}): LinkSegment[] {
  return [...weights.keys()].flatMap((targetId) => {
    const target = positions.get(targetId);
    return target === undefined ? [] : [{ end: target, start: point, targetId }];
  });
}

function toNeighborCells(cell: GridCell): GridCell[] {
  return [-1, 0, 1].flatMap((rowStep) =>
    [-1, 0, 1].flatMap((columnStep) =>
      rowStep === 0 && columnStep === 0
        ? []
        : [{ column: cell.column + columnStep, row: cell.row + rowStep }],
    ),
  );
}

function toPairTotal(linked: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const pairCount of linked.values()) total += pairCount;
  return total;
}

function toPlacementOrder({
  ids,
  rankOf,
  weights,
}: {
  ids: readonly string[];
  rankOf: (id: string) => number;
  weights: WeightMap;
}): string[] {
  const pending = new Set(ids);
  const pullById = new Map<string, number>();
  const totalWeightOf = (id: string) =>
    [...(weights.get(id)?.values() ?? [])].reduce((sum, weight) => sum + weight, 0);
  const order: string[] = [];
  while (pending.size > 0) {
    const pulled = [...pending].filter((id) => (pullById.get(id) ?? 0) > 0);
    const next =
      pulled.length > 0
        ? pickStrongest({ candidates: pulled, rankOf, scoreOf: (id) => pullById.get(id) ?? 0 })
        : pickStrongest({ candidates: pending, rankOf, scoreOf: totalWeightOf });
    if (next === null) break;
    pending.delete(next);
    order.push(next);
    for (const [otherId, weight] of weights.get(next) ?? new Map<string, number>()) {
      if (pending.has(otherId)) pullById.set(otherId, (pullById.get(otherId) ?? 0) + weight);
    }
  }
  return order;
}

function toPoint({
  cell,
  cellSize,
}: {
  cell: GridCell;
  cellSize: CellSize;
}): RelationshipGraphPoint {
  return { x: cell.column * cellSize.width, y: cell.row * cellSize.height };
}

function toRingPoint({
  angle,
  center,
  radius,
}: {
  angle: number;
  center: RelationshipGraphPoint;
  radius: number;
}): RelationshipGraphPoint {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
}

function toSpotConflicts({
  context,
  id,
  linked,
  point,
}: {
  context: CompactionContext;
  id: string;
  linked: ReadonlyMap<string, number>;
  point: RelationshipGraphPoint;
}): SpotConflicts {
  const input = { context, id, limit: Number.POSITIVE_INFINITY, linked, point };
  const obstacles = toConflictObstacles(context);
  return {
    crossings: countSpotConflicts({ ...input, obstacles: obstacles.crossings }),
    nearMisses: countSpotConflicts({ ...input, obstacles: obstacles.nearMisses }),
  };
}

function toWeightMap(pairs: readonly WeightedPair[]): WeightMap {
  const weights = new Map<string, Map<string, number>>();
  const add = ({ fromId, toId, weight }: { fromId: string; toId: string; weight: number }) => {
    const row = weights.get(fromId) ?? new Map<string, number>();
    row.set(toId, (row.get(toId) ?? 0) + weight);
    weights.set(fromId, row);
  };
  for (const pair of pairs) {
    add({ fromId: pair.leftId, toId: pair.rightId, weight: pair.weight });
    add({ fromId: pair.rightId, toId: pair.leftId, weight: pair.weight });
  }
  return weights;
}
