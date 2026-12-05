import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GraphPersonCover } from "./use-graph-person-camera";

import { isNetworkPaneMeasured, useGraphNetworkCamera } from "./use-graph-network-camera";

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

const NEARBY_NEIGHBOR_CARD: Card = {
  height: 96,
  id: "cluster:group:tully",
  width: 220,
  x: 700,
  y: 100,
};

const FOCUS_ZOOM = { max: 0.9, min: 0.5 } as const;

const TALL_OVERVIEW: Card[] = [
  { height: 96, id: "cluster:group:stark", width: 220, x: 0, y: 0 },
  { height: 96, id: "cluster:group:tully", width: 220, x: 400, y: 1500 },
  { height: 96, id: "cluster:group:frey", width: 220, x: 800, y: 3000 },
];

const BARE_COVER: GraphPersonCover = { bottom: 0, left: 0, right: 0, top: 0 };

const TALL_GROUP_MAP: Card[] = [
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000001", width: 144, x: 0, y: 0 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000002", width: 144, x: 176, y: 0 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000003", width: 144, x: 0, y: 144 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000004", width: 144, x: 176, y: 144 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000005", width: 144, x: 0, y: 288 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000006", width: 144, x: 176, y: 288 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000007", width: 144, x: 0, y: 432 },
  { height: 112, id: "0b0b0b0b-0000-4000-8000-000000000008", width: 144, x: 176, y: 432 },
  { height: 96, id: "cluster:group:baratheon", width: 208, x: 2000, y: 0 },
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

  it("brings a nearby neighbor group into the first view of a group map", () => {
    showCards([...MEMBER_CARDS, NEARBY_NEIGHBOR_CARD]);

    const viewport = cameraHook().start(COVER);

    expect(viewport).not.toBeNull();
    const { x, y, zoom } = viewport ?? { x: 0, y: 0, zoom: 1 };
    const { height, width } = NEARBY_NEIGHBOR_CARD;
    expect(NEARBY_NEIGHBOR_CARD.x * zoom + x).toBeGreaterThanOrEqual(AREA.left);
    expect((NEARBY_NEIGHBOR_CARD.x + width) * zoom + x).toBeLessThanOrEqual(AREA.right);
    expect(NEARBY_NEIGHBOR_CARD.y * zoom + y).toBeGreaterThanOrEqual(AREA.top);
    expect((NEARBY_NEIGHBOR_CARD.y + height) * zoom + y).toBeLessThanOrEqual(AREA.bottom);
  });

  it("frames a group map with a nearby neighbor group at a readable zoom", () => {
    showCards([...MEMBER_CARDS, NEARBY_NEIGHBOR_CARD]);

    const viewport = cameraHook().start(COVER);

    expect(viewport?.zoom).toBeGreaterThanOrEqual(FOCUS_ZOOM.min);
    expect(viewport?.zoom).toBeLessThanOrEqual(FOCUS_ZOOM.max);
  });

  it("starts a group map taller than the canvas at its top member row", () => {
    pane.width = 1031;
    pane.height = 212;
    showCards(TALL_GROUP_MAP);

    cameraHook().start(BARE_COVER);

    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith({ x: 435.5, y: 8, zoom: 0.5 });
  });

  it("keeps a group map in the middle when its members fit at the lowest focus zoom", () => {
    pane.width = 1031;
    pane.height = 300;
    showCards(TALL_GROUP_MAP);

    cameraHook().start(BARE_COVER);

    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith({ x: 435.5, y: 14, zoom: 0.5 });
  });

  it("centres the members with the group title band once it fits at the lowest focus zoom", () => {
    pane.width = 1031;
    pane.height = 360;
    showCards(TALL_GROUP_MAP);

    cameraHook().start(BARE_COVER);

    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith({ x: 435.5, y: 56, zoom: 0.5 });
  });

  it("frames every card of a group map when only the title band above its members runs past the canvas", () => {
    pane.width = 1031;
    pane.height = 300;
    showCards([
      ...TALL_GROUP_MAP.filter((card) => !card.id.startsWith("cluster:")),
      { height: 96, id: "cluster:group:tarth", width: 208, x: 400, y: 224 },
    ]);

    cameraHook().start(BARE_COVER);

    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith({ x: 363.5, y: 14, zoom: 0.5 });
  });

  it("brings every neighbor group into the first view when the whole group map fits at the lowest focus zoom", () => {
    pane.width = 1001;
    pane.height = 554;
    const neighbors: Card[] = [
      { height: 96, id: "cluster:group:velaryon", width: 208, x: 56, y: -260 },
      { height: 96, id: "cluster:group:estermont", width: 208, x: 56, y: 704 },
    ];
    const cards = [
      ...TALL_GROUP_MAP.filter((card) => !card.id.startsWith("cluster:")),
      ...neighbors,
    ];
    showCards(cards);
    const cover: GraphPersonCover = { ...BARE_COVER, right: 64 };

    const viewport = cameraHook().start(cover);

    expect(viewport).not.toBeNull();
    const { x, y, zoom } = viewport ?? { x: 0, y: 0, zoom: 1 };
    expect(zoom).toBeGreaterThanOrEqual(FOCUS_ZOOM.min);
    for (const card of cards) {
      expect(card.x * zoom + x).toBeGreaterThanOrEqual(0);
      expect((card.x + card.width) * zoom + x).toBeLessThanOrEqual(pane.width - cover.right);
      expect(card.y * zoom + y).toBeGreaterThanOrEqual(0);
      expect((card.y + card.height) * zoom + y).toBeLessThanOrEqual(pane.height);
    }
  });

  it("starts nowhere when no card has been measured yet", () => {
    expect(cameraHook().start(COVER)).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });
});

describe("useGraphNetworkCamera keepInView", () => {
  it("keeps the camera while at least half of a card still shows on the canvas", () => {
    showCards([{ height: 64, id: "edge", width: 160, x: 0, y: 300 }]);

    const viewport = cameraHook().keepInView({
      cover: COVER,
      viewport: { x: -80, y: 0, zoom: 1 },
    });

    expect(viewport).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });

  it("frames the map again when only a sliver of a card shows above the bottom edge", () => {
    showCards([{ height: 96, id: "cluster:group:stark", width: 208, x: 0, y: 0 }]);
    const camera = cameraHook();
    const framed = camera.start(COVER);
    flow.setViewport.mockClear();

    const viewport = camera.keepInView({
      cover: COVER,
      viewport: { x: 400, y: AREA.bottom - 16, zoom: 0.8 },
    });

    expect(framed).not.toBeNull();
    expect(viewport).toEqual(framed);
    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith(framed);
  });

  it("keeps the camera when a zoomed-in card larger than the canvas fills it", () => {
    showCards([{ height: 96, id: "cluster:group:stark", width: 208, x: 0, y: 0 }]);

    const viewport = cameraHook().keepInView({
      cover: COVER,
      viewport: { x: -100, y: 0, zoom: 12 },
    });

    expect(viewport).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });

  it("keeps the camera for a card fully inside that touches the right edge", () => {
    showCards([{ height: 64, id: "right-edge", width: 160, x: 976, y: 300 }]);

    const viewport = cameraHook().keepInView({
      cover: COVER,
      viewport: { x: 0, y: 0, zoom: 1 },
    });

    expect(viewport).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });

  it("frames the map again once every card has left the canvas", () => {
    showCards(MEMBER_CARDS);
    const camera = cameraHook();
    const framed = camera.start(COVER);
    flow.setViewport.mockClear();

    const viewport = camera.keepInView({ cover: COVER, viewport: { x: -5000, y: 0, zoom: 1 } });

    expect(framed).not.toBeNull();
    expect(viewport).toEqual(framed);
    expect(flow.setViewport).toHaveBeenCalledExactlyOnceWith(framed);
  });
});

describe("useGraphNetworkCamera reveal", () => {
  it("leaves the camera alone for a card fully inside the canvas", () => {
    showCards([{ height: 64, id: "inside", width: 160, x: 400, y: 300 }]);

    expect(cameraHook().reveal({ cover: COVER, id: "inside" })).toBeNull();
    expect(flow.setViewport).not.toHaveBeenCalled();
  });

  it("leaves the camera alone for a card that ends just above the bottom edge", () => {
    showCards([{ height: 64, id: "low", width: 160, x: 400, y: 626 }]);

    expect(cameraHook().reveal({ cover: COVER, id: "low" })).toBeNull();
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

describe("isNetworkPaneMeasured", () => {
  it("accepts a pane whose measured size matches its rendered size", () => {
    expect(
      isNetworkPaneMeasured({
        domNode: { offsetHeight: 554, offsetWidth: 1165 },
        height: 554,
        width: 1165,
      }),
    ).toBe(true);
  });

  it("rejects a stale width kept after the panel became an overlay", () => {
    expect(
      isNetworkPaneMeasured({
        domNode: { offsetHeight: 554, offsetWidth: 1165 },
        height: 554,
        width: 793,
      }),
    ).toBe(false);
  });

  it("rejects the fallback size of a hidden pane", () => {
    expect(
      isNetworkPaneMeasured({
        domNode: { offsetHeight: 0, offsetWidth: 0 },
        height: 500,
        width: 500,
      }),
    ).toBe(false);
  });

  it("accepts the stored size when there is no pane to measure", () => {
    expect(isNetworkPaneMeasured({ domNode: null, height: 554, width: 1165 })).toBe(true);
  });
});
