import type { Nullable } from "@app/shared";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";

export const GRAPH_PERSON_CAMERA = {
  detail: { detailFrom: 0.7, normalFrom: 0.45 },
  fitPasses: 3,
  plate: { below: 52, side: 32 },
  readableZoom: 0.65,
} as const;

export type GraphPersonArea = { height: number; width: number; x: number; y: number };

export type GraphPersonBox = {
  height: number;
  hop: Nullable<number>;
  width: number;
  x: number;
  y: number;
};

export type GraphPersonDetailLevel = "detail" | "far" | "normal";

export type GraphPersonInsets = { bottom: number; left: number; right: number; top: number };

export type GraphPersonOuterRing = { center: RelationshipGraphPoint; radius: number };

export type GraphPersonPaneFrame = GraphPersonPaneSize & { left: number; top: number };

export type GraphPersonPaneSize = { height: number; width: number };

export type GraphPersonRevealTarget = { box: GraphPersonBox; label: Nullable<GraphPersonArea> };

export type GraphPersonScreenRect = GraphPersonInsets;

export type GraphPersonViewport = { x: number; y: number; zoom: number };

type ZoomRange = { maxZoom: number; minZoom: number };

export function anchorGraphPersonViewport({
  next,
  previous,
  viewport,
}: {
  next: GraphPersonPaneSize;
  previous: GraphPersonPaneSize;
  viewport: GraphPersonViewport;
}): GraphPersonViewport {
  return {
    x: viewport.x + (next.width - previous.width) / 2,
    y: viewport.y + (next.height - previous.height) / 2,
    zoom: viewport.zoom,
  };
}

export function fitGraphPersonBounds({
  area,
  bounds,
  padding,
  zoom,
}: {
  area: GraphPersonArea;
  bounds: GraphPersonArea;
  padding: number;
  zoom: ZoomRange;
}): GraphPersonViewport {
  const usableWidth = area.width * (1 - padding * 2);
  const usableHeight = area.height * (1 - padding * 2);
  const fitted = Math.min(
    usableWidth / Math.max(bounds.width, 1),
    usableHeight / Math.max(bounds.height, 1),
  );
  const scale = Math.min(Math.max(fitted, zoom.minZoom), zoom.maxZoom);
  return {
    x: area.x + area.width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: area.y + area.height / 2 - (bounds.y + bounds.height / 2) * scale,
    zoom: scale,
  };
}

export function fitGraphPersonMap({
  area,
  bounds,
  labelBoxesAt,
  padding,
  zoom,
}: {
  area: GraphPersonArea;
  bounds: GraphPersonArea;
  labelBoxesAt: (zoom: number) => readonly GraphPersonArea[];
  padding: number;
  zoom: ZoomRange;
}): GraphPersonViewport {
  return Array.from({ length: GRAPH_PERSON_CAMERA.fitPasses }).reduce<GraphPersonViewport>(
    (viewport) =>
      fitGraphPersonBounds({
        area,
        bounds: toUnionArea([bounds, ...labelBoxesAt(viewport.zoom)]),
        padding,
        zoom,
      }),
    fitGraphPersonBounds({ area, bounds, padding, zoom }),
  );
}

export function keepGraphPersonScreenAnchor({
  anchor,
  area,
  next,
  previous,
  viewport,
}: {
  anchor: Nullable<RelationshipGraphPoint>;
  area: GraphPersonArea;
  next: GraphPersonPaneFrame;
  previous: GraphPersonPaneFrame;
  viewport: GraphPersonViewport;
}): GraphPersonViewport {
  const shifted = {
    x: viewport.x + (next.width === previous.width ? 0 : previous.left - next.left),
    y: viewport.y + (next.height === previous.height ? 0 : previous.top - next.top),
    zoom: viewport.zoom,
  };
  if (anchor === null) return shifted;
  const before = toScreenPoint({ point: anchor, viewport });
  const wasVisible =
    before.x >= 0 && before.x <= previous.width && before.y >= 0 && before.y <= previous.height;
  if (!wasVisible) return shifted;
  const after = toScreenPoint({ point: anchor, viewport: shifted });
  return {
    x: shifted.x + toClampShift({ end: area.x + area.width, start: area.x, value: after.x }),
    y: shifted.y + toClampShift({ end: area.y + area.height, start: area.y, value: after.y }),
    zoom: shifted.zoom,
  };
}

export function toGraphPersonBounds({
  boxes,
  ring,
}: {
  boxes: readonly GraphPersonBox[];
  ring: Nullable<GraphPersonOuterRing>;
}): Nullable<GraphPersonArea> {
  if (boxes.length === 0) return null;
  const { below, side } = GRAPH_PERSON_CAMERA.plate;
  const left = boxes.map((box) => box.x - side);
  const right = boxes.map((box) => box.x + box.width + side);
  const top = boxes.map((box) => box.y);
  const bottom = boxes.map((box) => box.y + box.height + below);
  if (ring !== null) {
    left.push(ring.center.x - ring.radius);
    right.push(ring.center.x + ring.radius);
    top.push(ring.center.y - ring.radius);
    bottom.push(ring.center.y + ring.radius);
  }
  const x = Math.min(...left);
  const y = Math.min(...top);
  return { height: Math.max(...bottom) - y, width: Math.max(...right) - x, x, y };
}

export function toGraphPersonDetailLevel(zoom: number): GraphPersonDetailLevel {
  if (zoom >= GRAPH_PERSON_CAMERA.detail.detailFrom) return "detail";
  return zoom >= GRAPH_PERSON_CAMERA.detail.normalFrom ? "normal" : "far";
}

export function toGraphPersonInitialViewport({
  area,
  boxes,
  padding,
  ring,
  zoom,
}: {
  area: GraphPersonArea;
  boxes: readonly GraphPersonBox[];
  padding: number;
  ring: Nullable<GraphPersonOuterRing>;
  zoom: ZoomRange;
}): Nullable<GraphPersonViewport> {
  const overall = toGraphPersonBounds({ boxes, ring });
  if (overall === null) return null;
  const overview = fitGraphPersonBounds({ area, bounds: overall, padding, zoom });
  const near = boxes.filter((box) => box.hop !== null && box.hop <= 1);
  if (overview.zoom >= GRAPH_PERSON_CAMERA.readableZoom || near.length === boxes.length) {
    return overview;
  }
  const nearby = toGraphPersonBounds({ boxes: near, ring: null });
  return fitGraphPersonBounds({
    area,
    bounds: nearby ?? overall,
    padding,
    zoom: {
      maxZoom: zoom.maxZoom,
      minZoom: Math.max(zoom.minZoom, GRAPH_PERSON_CAMERA.readableZoom),
    },
  });
}

export function toGraphPersonRevealTargets(
  targets: readonly GraphPersonRevealTarget[],
): GraphPersonArea[] {
  return targets.flatMap(({ box, label }) => {
    if (label !== null)
      return [{ height: box.height, width: box.width, x: box.x, y: box.y }, label];
    const padded = toGraphPersonBounds({ boxes: [box], ring: null });
    return padded === null ? [] : [padded];
  });
}

export function toGraphPersonRevealViewport({
  area,
  targets,
  viewport,
}: {
  area: GraphPersonArea;
  targets: readonly GraphPersonArea[];
  viewport: GraphPersonViewport;
}): Nullable<GraphPersonViewport> {
  if (targets.length === 0) return null;
  const bounds = toUnionArea(targets);
  const { x, y, zoom } = viewport;
  const shiftX = toRevealShift({
    end: area.x + area.width,
    size: bounds.width * zoom,
    start: area.x,
    value: bounds.x * zoom + x,
  });
  const shiftY = toRevealShift({
    end: area.y + area.height,
    size: bounds.height * zoom,
    start: area.y,
    value: bounds.y * zoom + y,
  });
  if (shiftX === 0 && shiftY === 0) return null;
  return { x: x + shiftX, y: y + shiftY, zoom };
}

export function toGraphPersonSafeInsets({
  minimum,
  overlays,
  pane,
}: {
  minimum: GraphPersonInsets;
  overlays: readonly GraphPersonScreenRect[];
  pane: GraphPersonScreenRect;
}): GraphPersonInsets {
  return overlays.reduce<GraphPersonInsets>((insets, overlay) => {
    if (!isInsidePane({ overlay, pane })) return insets;
    const [side, band] = toNearestBand({ overlay, pane });
    return { ...insets, [side]: Math.max(insets[side], band) };
  }, minimum);
}

function isInsidePane({
  overlay,
  pane,
}: {
  overlay: GraphPersonScreenRect;
  pane: GraphPersonScreenRect;
}): boolean {
  const hasSize = overlay.right > overlay.left && overlay.bottom > overlay.top;
  return (
    hasSize &&
    overlay.left < pane.right &&
    overlay.right > pane.left &&
    overlay.top < pane.bottom &&
    overlay.bottom > pane.top
  );
}

function toClampShift({ end, start, value }: { end: number; start: number; value: number }) {
  if (end < start) return 0;
  if (value < start) return start - value;
  return value > end ? end - value : 0;
}

function toNearestBand({
  overlay,
  pane,
}: {
  overlay: GraphPersonScreenRect;
  pane: GraphPersonScreenRect;
}): readonly [keyof GraphPersonInsets, number] {
  const bands = [
    ["top", overlay.bottom - pane.top],
    ["right", pane.right - overlay.left],
    ["bottom", pane.bottom - overlay.top],
    ["left", overlay.right - pane.left],
  ] as const;
  return bands.reduce<readonly [keyof GraphPersonInsets, number]>(
    (nearest, band) => (band[1] < nearest[1] ? band : nearest),
    bands[0],
  );
}

function toRevealShift({
  end,
  size,
  start,
  value,
}: {
  end: number;
  size: number;
  start: number;
  value: number;
}): number {
  if (size > end - start) return start + (end - start - size) / 2 - value;
  if (value < start) return start - value;
  if (value + size > end) return end - (value + size);
  return 0;
}

function toScreenPoint({
  point,
  viewport,
}: {
  point: RelationshipGraphPoint;
  viewport: GraphPersonViewport;
}): RelationshipGraphPoint {
  return { x: point.x * viewport.zoom + viewport.x, y: point.y * viewport.zoom + viewport.y };
}

function toUnionArea(areas: readonly GraphPersonArea[]): GraphPersonArea {
  const x = Math.min(...areas.map((area) => area.x));
  const y = Math.min(...areas.map((area) => area.y));
  return {
    height: Math.max(...areas.map((area) => area.y + area.height)) - y,
    width: Math.max(...areas.map((area) => area.x + area.width)) - x,
    x,
    y,
  };
}
