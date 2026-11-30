import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GraphPersonCover } from "./use-graph-person-camera";

import { useGraphNetworkCamera } from "./use-graph-network-camera";

type Card = { height: number; id: string; width: number; x: number; y: number };

const flow = vi.hoisted(() => ({ getViewport: vi.fn(), setViewport: vi.fn() }));

const pane = vi.hoisted(() => ({
  height: 0,
  nodeLookup: new Map<string, unknown>(),
  width: 0,
}));

vi.mock("@xyflow/react", () => ({
  useReactFlow: () => flow,
  useStoreApi: () => ({ getState: () => pane }),
}));

const COVER: GraphPersonCover = { bottom: 0, left: 0, right: 64, top: 48 };

const AREA = { bottom: 700, left: 0, right: 1136, top: 48 } as const;

const READABLE_ZOOM = { max: 0.9, min: 0.8 } as const;

const CENTER_TOLERANCE = (AREA.bottom - AREA.top) / 10;

const MEMBER_CARDS: Card[] = [
  { height: 64, id: "0a0a0a0a-0000-4000-8000-000000000001", width: 160, x: 0, y: 0 },
  { height: 64, id: "0a0a0a0a-0000-4000-8000-000000000002", width: 160, x: 300, y: 0 },
  { height: 64, id: "0a0a0a0a-0000-4000-8000-000000000003", width: 160, x: 0, y: 200 },
  { height: 64, id: "0a0a0a0a-0000-4000-8000-000000000004", width: 160, x: 300, y: 200 },
];

const MEMBER_BOX = { bottom: 264, left: 0, right: 460, top: 0 } as const;

const NEIGHBOR_CARD: Card = {
  height: 96,
  id: "cluster:group:lannister",
  width: 220,
  x: 2000,
  y: 2000,
};

const TALL_OVERVIEW: Card[] = [
  { height: 96, id: "cluster:group:stark", width: 220, x: 0, y: 0 },
  { height: 96, id: "cluster:group:tully", width: 220, x: 400, y: 1500 },
  { height: 96, id: "cluster:group:frey", width: 220, x: 800, y: 3000 },
];

function cameraHook() {
  return renderHook(() => useGraphNetworkCamera()).result.current;
}

function showCards(cards: readonly Card[]) {
  pane.nodeLookup = new Map(
    cards.map((card) => [
      card.id,
      {
        id: card.id,
        internals: { positionAbsolute: { x: card.x, y: card.y } },
        measured: { height: card.height, width: card.width },
      },
    ]),
  );
}

beforeEach(() => {
  pane.height = 700;
  pane.width = 1200;
  showCards([]);
  flow.getViewport.mockReset();
  flow.setViewport.mockReset();
  flow.getViewport.mockReturnValue({ x: 0, y: 0, zoom: 1 });
});

describe("useGraphNetworkCamera start", () => {
  it("does not zoom a small overview in past the readable band", () => {
    showCards([{ height: 96, id: "cluster:group:stark", width: 220, x: 0, y: 0 }]);

    const viewport = cameraHook().start(COVER);

    expect(viewport?.zoom).toBeGreaterThanOrEqual(READABLE_ZOOM.min);
    expect(viewport?.zoom).toBeLessThanOrEqual(READABLE_ZOOM.max);
  });

  it("does not zoom a tall overview out below the readable band", () => {
    showCards(TALL_OVERVIEW);

    const viewport = cameraHook().start(COVER);

    expect(viewport?.zoom).toBeGreaterThanOrEqual(READABLE_ZOOM.min);
    expect(viewport?.zoom).toBeLessThanOrEqual(READABLE_ZOOM.max);
  });

  it("starts a tall overview at its top edge instead of its middle", () => {
    showCards(TALL_OVERVIEW);

    const viewport = cameraHook().start(COVER);

    expect(viewport?.y).toBeGreaterThanOrEqual(AREA.top);
    expect(viewport?.y).toBeLessThan(AREA.top + CENTER_TOLERANCE);
  });

  it("frames the member cards of a group map in the middle of the canvas", () => {
    showCards([...MEMBER_CARDS, NEIGHBOR_CARD]);

    const viewport = cameraHook().start(COVER);

    expect(viewport).not.toBeNull();
    const { x, y, zoom } = viewport ?? { x: 0, y: 0, zoom: 1 };
    const middle = {
      x: ((MEMBER_BOX.left + MEMBER_BOX.right) / 2) * zoom + x,
      y: ((MEMBER_BOX.top + MEMBER_BOX.bottom) / 2) * zoom + y,
    };
    expect(middle.x).toBeCloseTo((AREA.left + AREA.right) / 2);
    expect(Math.abs(middle.y - (AREA.top + AREA.bottom) / 2)).toBeLessThan(CENTER_TOLERANCE);
  });

  it("keeps every member card of a group map inside the canvas", () => {
    showCards([...MEMBER_CARDS, NEIGHBOR_CARD]);

    const viewport = cameraHook().start(COVER);

    const { x, y, zoom } = viewport ?? { x: 0, y: 0, zoom: 1 };
    expect(MEMBER_BOX.left * zoom + x).toBeGreaterThanOrEqual(AREA.left);
    expect(MEMBER_BOX.right * zoom + x).toBeLessThanOrEqual(AREA.right);
    expect(MEMBER_BOX.top * zoom + y).toBeGreaterThanOrEqual(AREA.top);
    expect(MEMBER_BOX.bottom * zoom + y).toBeLessThanOrEqual(AREA.bottom);
  });

  it("leaves a far neighbor group out of the first view of a group map", () => {
    showCards([...MEMBER_CARDS, NEIGHBOR_CARD]);

    const viewport = cameraHook().start(COVER);

    const { x, zoom } = viewport ?? { x: 0, y: 0, zoom: 1 };
    expect(NEIGHBOR_CARD.x * zoom + x).toBeGreaterThan(AREA.right);
  });

  it("starts nowhere when no card has been measured yet", () => {
    expect(cameraHook().start(COVER)).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });
});

describe("useGraphNetworkCamera reveal", () => {
  it("leaves the camera alone for a card fully inside the canvas", () => {
    showCards([{ height: 64, id: "inside", width: 160, x: 400, y: 300 }]);

    expect(cameraHook().reveal({ cover: COVER, id: "inside" })).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });

  it("pans only sideways at the same zoom to bring in a card past the right edge", () => {
    showCards([{ height: 64, id: "outside", width: 160, x: 1100, y: 300 }]);

    const viewport = cameraHook().reveal({ cover: COVER, id: "outside" });

    expect(viewport).toMatchObject({ y: 0, zoom: 1 });
    const x = viewport?.x ?? 0;
    expect(x).toBeLessThan(0);
    expect(1100 + 160 + x).toBeLessThanOrEqual(AREA.right);
    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith(viewport);
  });

  it("reveals nothing for a card that is not on the canvas", () => {
    expect(cameraHook().reveal({ cover: COVER, id: "missing" })).toBeNull();
  });
});
