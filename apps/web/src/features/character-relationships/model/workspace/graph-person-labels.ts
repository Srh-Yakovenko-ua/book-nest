import type { Nullable } from "@app/shared";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type { GraphConnection } from "./graph-connections";
import type { GraphPersonArea, GraphPersonDetailLevel } from "./graph-person-camera";
import type { GraphPersonFocus } from "./graph-person-emphasis";

import { toGraphPersonDetailLevel } from "./graph-person-camera";

export const GRAPH_PERSON_LABELS = {
  gap: 6,
  plate: {
    default: { charWidth: 6.6, chrome: 18, line: 15, maxWidth: 128, nodeHalf: 36, padding: 6 },
    root: { charWidth: 7.8, chrome: 44, line: 18, maxWidth: 176, nodeHalf: 56, padding: 10 },
  },
  rankOrder: ["root", "selected", "active", "neighbour", "other"],
  readableScale: 0.9,
  zoomPercent: { max: 90, min: 5, step: 5 },
} as const;

export type GraphPersonLabelCandidate = {
  hop: Nullable<number>;
  id: string;
  name: string;
  position: RelationshipGraphPoint;
  rank: GraphPersonLabelRank;
};

export type GraphPersonLabelFrame = {
  anchor: RelationshipGraphPoint;
  box: GraphPersonArea;
  side: GraphPersonLabelSide;
};

export type GraphPersonLabelPlacement =
  (GraphPersonLabelFrame & { kind: "readable" }) | { kind: "hidden" } | { kind: "plate" };

export type GraphPersonLabelRank = (typeof GRAPH_PERSON_LABELS.rankOrder)[number];

export type GraphPersonLabels = (
  view: GraphPersonLabelView,
) => ReadonlyMap<string, GraphPersonLabelPlacement>;

export type GraphPersonLabelSide = "above" | "below";

export type GraphPersonLabelView = { level: GraphPersonDetailLevel; zoom: number };

type LabelCharacter = { hop: Nullable<number>; node: { displayName: string } };

type LabelNode = { id: string; position: RelationshipGraphPoint };

const LABEL_PLACEMENT = {
  hidden: { kind: "hidden" },
  plate: { kind: "plate" },
} as const satisfies Record<string, GraphPersonLabelPlacement>;

export function createGraphPersonLabels(
  readCandidates: () => readonly GraphPersonLabelCandidate[],
): GraphPersonLabels {
  const placementsByView = new Map<string, ReadonlyMap<string, GraphPersonLabelPlacement>>();
  let candidates: Nullable<readonly GraphPersonLabelCandidate[]> = null;
  return ({ level, zoom }) => {
    const key = `${level}:${zoom}`;
    const cached = placementsByView.get(key);
    if (cached !== undefined) return cached;
    candidates ??= readCandidates();
    const placements = toGraphPersonLabelPlacements({ candidates, level, zoom });
    placementsByView.set(key, placements);
    return placements;
  };
}

export function isGraphPersonReadableRank(rank: GraphPersonLabelRank): boolean {
  return rank === "root" || rank === "selected" || rank === "active";
}

export function toGraphPersonFocusIds({
  connections,
  focus,
}: {
  connections: ReadonlyMap<string, Pick<GraphConnection, "sourceId" | "targetId">>;
  focus: GraphPersonFocus;
}): ReadonlySet<string> {
  if (focus === null) return new Set();
  if (focus.kind === "character") return new Set([focus.id]);
  const connection = connections.get(focus.id);
  return new Set(connection === undefined ? [] : [connection.sourceId, connection.targetId]);
}

export function toGraphPersonLabelCandidates({
  activeIds,
  characters,
  emphasizedIds,
  nodes,
  rootId,
  selectedIds,
}: {
  activeIds: ReadonlySet<string>;
  characters: ReadonlyMap<string, LabelCharacter>;
  emphasizedIds: ReadonlySet<string>;
  nodes: readonly LabelNode[];
  rootId: string;
  selectedIds: ReadonlySet<string>;
}): GraphPersonLabelCandidate[] {
  return nodes.flatMap((node) => {
    const character = characters.get(node.id);
    if (character === undefined) return [];
    return [
      {
        hop: character.hop,
        id: node.id,
        name: character.node.displayName,
        position: node.position,
        rank: toGraphPersonLabelRank({
          activeIds,
          emphasizedIds,
          id: node.id,
          rootId,
          selectedIds,
        }),
      },
    ];
  });
}

export function toGraphPersonLabelPlacements({
  candidates,
  level,
  zoom,
}: GraphPersonLabelView & {
  candidates: readonly GraphPersonLabelCandidate[];
}): ReadonlyMap<string, GraphPersonLabelPlacement> {
  const placed: GraphPersonArea[] = [];
  const placements = new Map<string, GraphPersonLabelPlacement>();
  const scale = toGraphPersonLabelScale(zoom);
  for (const candidate of toPlacementOrder(candidates)) {
    placements.set(candidate.id, toPlacement({ candidate, level, placed, scale }));
  }
  return placements;
}

export function toGraphPersonLabelRank({
  activeIds,
  emphasizedIds,
  id,
  rootId,
  selectedIds,
}: {
  activeIds: ReadonlySet<string>;
  emphasizedIds: ReadonlySet<string>;
  id: string;
  rootId: string;
  selectedIds: ReadonlySet<string>;
}): GraphPersonLabelRank {
  if (id === rootId) return "root";
  if (selectedIds.has(id)) return "selected";
  if (activeIds.has(id)) return "active";
  return emphasizedIds.has(id) ? "neighbour" : "other";
}

export function toGraphPersonLabelScale(zoom: number): number {
  return Math.max(1, GRAPH_PERSON_LABELS.readableScale / Math.max(zoom, Number.EPSILON));
}

export function toGraphPersonLabelZoom(zoom: number): number {
  const { max, min, step } = GRAPH_PERSON_LABELS.zoomPercent;
  const percent = Math.floor(zoom * 100);
  return Math.min(max, Math.max(min, percent - (percent % step))) / 100;
}

export function toGraphPersonReadableBoxes(
  placements: ReadonlyMap<string, GraphPersonLabelPlacement>,
): GraphPersonArea[] {
  return [...placements.values()].flatMap((placement) =>
    placement.kind === "readable" ? [placement.box] : [],
  );
}

export function toGraphPersonReadableBoxesAt({
  ids,
  labels,
  zoom,
}: {
  ids: ReadonlySet<string>;
  labels: GraphPersonLabels;
  zoom: number;
}): ReadonlyMap<string, GraphPersonArea> {
  const labelZoom = toGraphPersonLabelZoom(zoom);
  const ratio = toGraphPersonLabelScale(zoom) / toGraphPersonLabelScale(labelZoom);
  const placements = labels({ level: toGraphPersonDetailLevel(zoom), zoom: labelZoom });
  return new Map(
    [...ids].flatMap((id) => {
      const placement = placements.get(id);
      if (placement?.kind !== "readable") return [];
      const width = placement.box.width * ratio;
      const height = placement.box.height * ratio;
      const top = placement.side === "below" ? placement.anchor.y : placement.anchor.y - height;
      return [[id, { height, width, x: placement.anchor.x - width / 2, y: top }] as const];
    }),
  );
}

function overlapsAny({
  box,
  placed,
}: {
  box: GraphPersonArea;
  placed: readonly GraphPersonArea[];
}): boolean {
  return placed.some(
    (other) =>
      box.x < other.x + other.width &&
      other.x < box.x + box.width &&
      box.y < other.y + other.height &&
      other.y < box.y + box.height,
  );
}

function toLabelFrame({
  candidate,
  level,
  scale,
  side,
}: {
  candidate: GraphPersonLabelCandidate;
  level: GraphPersonDetailLevel;
  scale: number;
  side: GraphPersonLabelSide;
}): GraphPersonLabelFrame {
  const isRoot = candidate.rank === "root";
  const plate = GRAPH_PERSON_LABELS.plate[isRoot ? "root" : "default"];
  const textWidth = candidate.name.length * plate.charWidth;
  const wraps = textWidth + plate.chrome > plate.maxWidth && (isRoot || level === "detail");
  const width = Math.min(plate.maxWidth, textWidth + plate.chrome) * scale;
  const height = (plate.padding + plate.line * (wraps ? 2 : 1)) * scale;
  const { x, y } = candidate.position;
  const edge =
    side === "below"
      ? y + plate.nodeHalf + GRAPH_PERSON_LABELS.gap
      : y - plate.nodeHalf - GRAPH_PERSON_LABELS.gap;
  return {
    anchor: { x, y: edge },
    box: { height, width, x: x - width / 2, y: side === "below" ? edge : edge - height },
    side,
  };
}

function toPlacement({
  candidate,
  level,
  placed,
  scale,
}: {
  candidate: GraphPersonLabelCandidate;
  level: GraphPersonDetailLevel;
  placed: GraphPersonArea[];
  scale: number;
}): GraphPersonLabelPlacement {
  if (isGraphPersonReadableRank(candidate.rank)) {
    const frame = toReadableFrame({ candidate, level, placed, scale });
    placed.push(frame.box);
    return { ...frame, kind: "readable" };
  }
  if (candidate.rank === "other" && level === "far") return LABEL_PLACEMENT.hidden;
  const { box } = toLabelFrame({ candidate, level, scale: 1, side: "below" });
  if (overlapsAny({ box, placed })) return LABEL_PLACEMENT.hidden;
  placed.push(box);
  return LABEL_PLACEMENT.plate;
}

function toPlacementOrder(
  candidates: readonly GraphPersonLabelCandidate[],
): GraphPersonLabelCandidate[] {
  const rankIndex = (rank: GraphPersonLabelRank) => GRAPH_PERSON_LABELS.rankOrder.indexOf(rank);
  const hopOf = (candidate: GraphPersonLabelCandidate) => candidate.hop ?? Number.MAX_SAFE_INTEGER;
  return [...candidates].sort(
    (left, right) => rankIndex(left.rank) - rankIndex(right.rank) || hopOf(left) - hopOf(right),
  );
}

function toReadableFrame({
  candidate,
  level,
  placed,
  scale,
}: {
  candidate: GraphPersonLabelCandidate;
  level: GraphPersonDetailLevel;
  placed: readonly GraphPersonArea[];
  scale: number;
}): GraphPersonLabelFrame {
  const below = toLabelFrame({ candidate, level, scale, side: "below" });
  if (!overlapsAny({ box: below.box, placed })) return below;
  const above = toLabelFrame({ candidate, level, scale, side: "above" });
  return overlapsAny({ box: above.box, placed }) ? below : above;
}
