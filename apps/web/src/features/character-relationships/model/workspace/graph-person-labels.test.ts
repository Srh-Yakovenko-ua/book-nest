import { describe, expect, it, vi } from "vitest";

import type { RelationshipGraphPoint } from "../relationship-graph-layout";
import type {
  GraphPersonLabelCandidate,
  GraphPersonLabelFrame,
  GraphPersonLabelPlacement,
  GraphPersonLabelRank,
  GraphPersonLabelView,
} from "./graph-person-labels";

import {
  createGraphPersonLabels,
  toGraphPersonFocusIds,
  toGraphPersonLabelCandidates,
  toGraphPersonLabelPlacements,
  toGraphPersonLabelRank,
  toGraphPersonLabelScale,
  toGraphPersonLabelZoom,
  toGraphPersonReadableBoxesAt,
} from "./graph-person-labels";

const ORIGIN: RelationshipGraphPoint = { x: 0, y: 0 };

const FAR_AWAY: RelationshipGraphPoint = { x: 5000, y: 5000 };

const VIEW = {
  detail: { level: "detail", zoom: 0.9 },
  far: { level: "far", zoom: 0.2 },
  normal: { level: "normal", zoom: 0.5 },
} as const satisfies Record<string, GraphPersonLabelView>;

function candidate({
  hop = 1,
  id,
  position = ORIGIN,
  rank,
}: {
  hop?: number;
  id: string;
  position?: RelationshipGraphPoint;
  rank: GraphPersonLabelRank;
}): GraphPersonLabelCandidate {
  return { hop, id, name: id, position, rank };
}

function readableFrame(
  placements: ReadonlyMap<string, GraphPersonLabelPlacement>,
  id: string,
): GraphPersonLabelFrame {
  const placement = placements.get(id);
  if (placement?.kind !== "readable") throw new Error(`${id} has no readable label`);
  return placement;
}

describe("toGraphPersonLabelZoom", () => {
  it.each<{ expected: number; zoom: number }>([
    { expected: 0.2, zoom: 0.22 },
    { expected: 0.4, zoom: 0.449 },
    { expected: 0.45, zoom: 0.45 },
    { expected: 0.7, zoom: 0.7 },
    { expected: 0.9, zoom: 1.5 },
    { expected: 0.05, zoom: 0.01 },
  ])("maps zoom $zoom to the label zoom $expected", ({ expected, zoom }) => {
    expect(toGraphPersonLabelZoom(zoom)).toBe(expected);
  });
});

describe("toGraphPersonLabelScale", () => {
  it("enlarges labels about four times at 22% zoom", () => {
    expect(toGraphPersonLabelScale(0.22)).toBeCloseTo(4.09, 2);
  });

  it.each([0.9, 2])("keeps labels at their natural size at zoom %s", (zoom) => {
    expect(toGraphPersonLabelScale(zoom)).toBe(1);
  });
});

describe("toGraphPersonLabelRank", () => {
  const anna = "anna";
  const withAnna: ReadonlySet<string> = new Set([anna]);
  const empty: ReadonlySet<string> = new Set();

  it.each<{
    activeIds: ReadonlySet<string>;
    emphasizedIds: ReadonlySet<string>;
    rank: GraphPersonLabelRank;
    role: string;
    rootId: string;
    selectedIds: ReadonlySet<string>;
  }>([
    {
      activeIds: withAnna,
      emphasizedIds: withAnna,
      rank: "root",
      role: "the root that is also selected, active and a neighbour",
      rootId: anna,
      selectedIds: withAnna,
    },
    {
      activeIds: withAnna,
      emphasizedIds: withAnna,
      rank: "selected",
      role: "a selection that is also active and a neighbour",
      rootId: "root",
      selectedIds: withAnna,
    },
    {
      activeIds: withAnna,
      emphasizedIds: withAnna,
      rank: "active",
      role: "an active character that is also a neighbour",
      rootId: "root",
      selectedIds: empty,
    },
    {
      activeIds: empty,
      emphasizedIds: withAnna,
      rank: "neighbour",
      role: "a neighbour of the focus",
      rootId: "root",
      selectedIds: empty,
    },
    {
      activeIds: empty,
      emphasizedIds: empty,
      rank: "other",
      role: "anyone else",
      rootId: "root",
      selectedIds: empty,
    },
  ])("ranks $role as $rank", ({ activeIds, emphasizedIds, rank, rootId, selectedIds }) => {
    expect(
      toGraphPersonLabelRank({ activeIds, emphasizedIds, id: anna, rootId, selectedIds }),
    ).toBe(rank);
  });
});

describe("toGraphPersonFocusIds", () => {
  const connections = new Map([["anna:boris", { sourceId: "anna", targetId: "boris" }]]);

  it("is empty without a focus", () => {
    expect(toGraphPersonFocusIds({ connections, focus: null })).toEqual(new Set());
  });

  it("holds the focused character", () => {
    expect(
      toGraphPersonFocusIds({ connections, focus: { id: "clara", kind: "character" } }),
    ).toEqual(new Set(["clara"]));
  });

  it("holds both ends of the focused connection", () => {
    expect(
      toGraphPersonFocusIds({ connections, focus: { id: "anna:boris", kind: "connection" } }),
    ).toEqual(new Set(["anna", "boris"]));
  });

  it("is empty for a focused connection that is not on the map", () => {
    expect(
      toGraphPersonFocusIds({ connections, focus: { id: "anna:clara", kind: "connection" } }),
    ).toEqual(new Set());
  });
});

describe("toGraphPersonLabelCandidates", () => {
  const characters = new Map([
    ["anna", { hop: 2, node: { displayName: "Anna Karenina" } }],
    ["boris", { hop: 1, node: { displayName: "Boris Drubetskoy" } }],
  ]);

  it("names each node after its character with its hop, position and rank", () => {
    expect(
      toGraphPersonLabelCandidates({
        activeIds: new Set(),
        characters,
        emphasizedIds: new Set(["anna"]),
        nodes: [{ id: "anna", position: { x: 10, y: 20 } }],
        rootId: "boris",
        selectedIds: new Set(),
      }),
    ).toEqual([
      { hop: 2, id: "anna", name: "Anna Karenina", position: { x: 10, y: 20 }, rank: "neighbour" },
    ]);
  });

  it("skips nodes whose character is unknown", () => {
    const candidates = toGraphPersonLabelCandidates({
      activeIds: new Set(),
      characters,
      emphasizedIds: new Set(),
      nodes: [
        { id: "ghost", position: ORIGIN },
        { id: "boris", position: ORIGIN },
      ],
      rootId: "boris",
      selectedIds: new Set(),
    });

    expect(candidates.map((labelCandidate) => labelCandidate.id)).toEqual(["boris"]);
  });
});

describe("toGraphPersonLabelPlacements", () => {
  it.each([VIEW.far, VIEW.normal, VIEW.detail])(
    "keeps one entry per character at the $level zoom",
    (view) => {
      const placements = toGraphPersonLabelPlacements({
        candidates: [
          candidate({ id: "root", rank: "root" }),
          candidate({ id: "selected", position: { x: 400, y: 0 }, rank: "selected" }),
          candidate({ id: "neighbour", position: { x: 0, y: 400 }, rank: "neighbour" }),
          candidate({ id: "other", position: FAR_AWAY, rank: "other" }),
        ],
        ...view,
      });

      expect(new Set(placements.keys())).toEqual(
        new Set(["neighbour", "other", "root", "selected"]),
      );
    },
  );

  it.each<GraphPersonLabelRank>(["active", "root", "selected"])(
    "keeps the %s name readable at far zoom",
    (rank) => {
      const placements = toGraphPersonLabelPlacements({
        candidates: [candidate({ id: "anna", rank })],
        ...VIEW.far,
      });

      expect(placements.get("anna")?.kind).toBe("readable");
    },
  );

  it("keeps an ordinary character compact at far zoom", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [candidate({ id: "anna", rank: "other" })],
      ...VIEW.far,
    });

    expect(placements.get("anna")?.kind).toBe("hidden");
  });

  it("gives an ordinary character a name plate at normal zoom", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [candidate({ id: "anna", rank: "other" })],
      ...VIEW.normal,
    });

    expect(placements.get("anna")?.kind).toBe("plate");
  });

  it("gives a neighbour of the focus a small name plate at far zoom", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [candidate({ id: "anna", rank: "neighbour" })],
      ...VIEW.far,
    });

    expect(placements.get("anna")?.kind).toBe("plate");
  });

  it("keeps the root name at its on-screen size from 90% zoom when zoomed out to 20%", () => {
    const candidates = [candidate({ id: "root", rank: "root" })];
    const far = readableFrame(toGraphPersonLabelPlacements({ candidates, ...VIEW.far }), "root");
    const near = readableFrame(
      toGraphPersonLabelPlacements({ candidates, ...VIEW.detail }),
      "root",
    );

    expect(far.box.width * VIEW.far.zoom).toBeCloseTo(near.box.width * VIEW.detail.zoom);
    expect(far.box.height * VIEW.far.zoom).toBeCloseTo(near.box.height * VIEW.detail.zoom);
  });

  it("grows a readable label with zoom out while it stays on the same node edge", () => {
    const candidates = [candidate({ id: "anna", position: { x: 120, y: 80 }, rank: "selected" })];
    const far = readableFrame(toGraphPersonLabelPlacements({ candidates, ...VIEW.far }), "anna");
    const near = readableFrame(
      toGraphPersonLabelPlacements({ candidates, ...VIEW.detail }),
      "anna",
    );

    expect(far.box.width).toBeGreaterThan(near.box.width);
    expect(far.anchor).toEqual(near.anchor);
  });

  it("places the root name first and moves an overlapping selected name above its node", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [
        candidate({ id: "anna", rank: "selected" }),
        candidate({ id: "root", rank: "root" }),
      ],
      ...VIEW.normal,
    });

    expect(placements.get("root")).toMatchObject({ kind: "readable", side: "below" });
    expect(placements.get("anna")).toMatchObject({ kind: "readable", side: "above" });
  });

  it("keeps every priority name readable when both sides of the node are taken", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [
        candidate({ id: "root", rank: "root" }),
        candidate({ hop: 1, id: "anna", rank: "selected" }),
        candidate({ hop: 2, id: "boris", rank: "selected" }),
      ],
      ...VIEW.normal,
    });

    expect(["root", "anna", "boris"].map((id) => placements.get(id)?.kind)).toEqual([
      "readable",
      "readable",
      "readable",
    ]);
  });

  it("hides a neighbour name that overlaps the hovered character's label", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [
        candidate({ id: "boris", rank: "neighbour" }),
        candidate({ id: "anna", rank: "active" }),
      ],
      ...VIEW.normal,
    });

    expect(placements.get("boris")?.kind).toBe("hidden");
  });

  it("keeps a neighbour name plate that overlaps nothing", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [
        candidate({ id: "boris", position: FAR_AWAY, rank: "neighbour" }),
        candidate({ id: "anna", rank: "active" }),
      ],
      ...VIEW.normal,
    });

    expect(placements.get("boris")?.kind).toBe("plate");
  });

  it("names a neighbour before an ordinary character in the same spot", () => {
    const placements = toGraphPersonLabelPlacements({
      candidates: [
        candidate({ id: "clara", rank: "other" }),
        candidate({ id: "boris", rank: "neighbour" }),
      ],
      ...VIEW.normal,
    });

    expect(["boris", "clara"].map((id) => placements.get(id)?.kind)).toEqual(["plate", "hidden"]);
  });
});

describe("createGraphPersonLabels", () => {
  it("returns the same placements for a repeated view and reads the candidates once", () => {
    const readCandidates = vi.fn(() => [candidate({ id: "root", rank: "root" })]);
    const labels = createGraphPersonLabels(readCandidates);

    const first = labels(VIEW.normal);
    const second = labels({ level: "normal", zoom: 0.5 });

    expect(second).toBe(first);
    expect(readCandidates).toHaveBeenCalledOnce();
  });

  it("places the names anew for another zoom without reading the candidates again", () => {
    const readCandidates = vi.fn(() => [candidate({ id: "root", rank: "root" })]);
    const labels = createGraphPersonLabels(readCandidates);

    const normal = readableFrame(labels(VIEW.normal), "root");
    const far = readableFrame(labels(VIEW.far), "root");

    expect(far.box.width).toBeGreaterThan(normal.box.width);
    expect(readCandidates).toHaveBeenCalledOnce();
  });
});

describe("toGraphPersonReadableBoxesAt", () => {
  const naerys: GraphPersonLabelCandidate = {
    ...candidate({ hop: 2, id: "naerys", rank: "selected" }),
    name: "Naerys Targaryen",
  };
  const root = candidate({ hop: 0, id: "root", position: FAR_AWAY, rank: "root" });

  it("rescales a label placed at the floored label zoom to the real zoom", () => {
    const labels = createGraphPersonLabels(() => [root, naerys]);

    const boxes = toGraphPersonReadableBoxesAt({ ids: new Set(["naerys"]), labels, zoom: 0.24 });

    expect(boxes.get("naerys")).toEqual({
      height: expect.closeTo(78.75),
      width: expect.closeTo(463.5),
      x: expect.closeTo(-231.75),
      y: 42,
    });
  });

  it("returns the placed box unchanged at a zoom that sits on a label step", () => {
    const labels = createGraphPersonLabels(() => [root, naerys]);

    const boxes = toGraphPersonReadableBoxesAt({ ids: new Set(["naerys"]), labels, zoom: 0.5 });

    expect(boxes.get("naerys")).toEqual(readableFrame(labels(VIEW.normal), "naerys").box);
  });

  it("leaves out ids whose labels are not readable", () => {
    const neighbour = candidate({ id: "rhaenys", position: { x: 2000, y: 0 }, rank: "neighbour" });
    const other = candidate({ id: "aegon", position: { x: -2000, y: 0 }, rank: "other" });
    const labels = createGraphPersonLabels(() => [root, naerys, neighbour, other]);

    const boxes = toGraphPersonReadableBoxesAt({
      ids: new Set(["aegon", "naerys", "rhaenys"]),
      labels,
      zoom: 0.24,
    });

    expect([...boxes.keys()]).toEqual(["naerys"]);
  });
});
