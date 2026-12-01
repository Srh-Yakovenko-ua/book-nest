import type { Nullable } from "@app/shared";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";

export type GraphPersonCircle = { center: RelationshipGraphPoint; radius: number };

export type GraphPersonEdgeGeometry = {
  arrow: Nullable<string>;
  freeLength: number;
  label: RelationshipGraphPoint;
  path: string;
};

export type GraphPersonEdgeInput = {
  isDirected: boolean;
  offset: number;
  source: GraphPersonCircle;
  target: GraphPersonCircle;
};

export const PERSON_EDGE_GEOMETRY = {
  arrowHalfWidth: 5,
  arrowLength: 10,
  gap: 4,
  strokeSpacing: 6,
} as const;

export function toGraphPersonEdgeGeometry({
  isDirected,
  offset,
  source,
  target,
}: GraphPersonEdgeInput): Nullable<GraphPersonEdgeGeometry> {
  const delta = { x: target.center.x - source.center.x, y: target.center.y - source.center.y };
  const distance = Math.hypot(delta.x, delta.y);
  const startOffset = source.radius + PERSON_EDGE_GEOMETRY.gap;
  const endOffset = target.radius + PERSON_EDGE_GEOMETRY.gap;
  if (distance <= startOffset + endOffset) return null;

  const direction = { x: delta.x / distance, y: delta.y / distance };
  const normal = { x: -direction.y, y: direction.x };
  const startReach = toLaneReach({ offset, radius: startOffset });
  const endReach = toLaneReach({ offset, radius: endOffset });
  const start = along(along(source.center, direction, startReach), normal, offset);
  const end = along(along(target.center, direction, -endReach), normal, offset);
  const label = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const freeLength = distance - startReach - endReach;

  if (!isDirected) return { arrow: null, freeLength, label, path: toLinePath(start, end) };

  const base = along(end, direction, -PERSON_EDGE_GEOMETRY.arrowLength);
  const wing = {
    x: normal.x * PERSON_EDGE_GEOMETRY.arrowHalfWidth,
    y: normal.y * PERSON_EDGE_GEOMETRY.arrowHalfWidth,
  };
  return {
    arrow: [
      end,
      { x: base.x + wing.x, y: base.y + wing.y },
      { x: base.x - wing.x, y: base.y - wing.y },
    ]
      .map((point) => `${point.x},${point.y}`)
      .join(" "),
    freeLength,
    label,
    path: toLinePath(start, base),
  };
}

export function toGraphPersonStrokeOffsets(count: number): number[] {
  const middle = (count - 1) / 2;
  return Array.from(
    { length: count },
    (_, index) => (index - middle) * PERSON_EDGE_GEOMETRY.strokeSpacing,
  );
}

function along(
  point: RelationshipGraphPoint,
  direction: RelationshipGraphPoint,
  length: number,
): RelationshipGraphPoint {
  return { x: point.x + direction.x * length, y: point.y + direction.y * length };
}

function toLaneReach({ offset, radius }: { offset: number; radius: number }): number {
  return Math.sqrt(Math.max(0, radius * radius - offset * offset));
}

function toLinePath(start: RelationshipGraphPoint, end: RelationshipGraphPoint): string {
  return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
}
