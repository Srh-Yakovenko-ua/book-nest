import { describe, expect, it } from "vitest";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { toGenealogyAnchorShift } from "./graph-genealogy-camera-anchor";
import { GRAPH_SCENE_FLOW } from "./graph-scene-context";

const CHARACTER = {
  heir: "a3a3a3a3-0000-4000-8000-000000000002",
  lord: "a3a3a3a3-0000-4000-8000-000000000001",
  ward: "a3a3a3a3-0000-4000-8000-000000000003",
} as const;

describe("toGenealogyAnchorShift", () => {
  it("shifts the view by how far the layout moved the selected character", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.heir],
      next: [placed(CHARACTER.lord, 900, 700), placed(CHARACTER.heir, 260, 10)],
      previous: [placed(CHARACTER.lord, 0, 0), placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toEqual({ x: 160, y: -30 });
  });

  it("keeps the view in place when no character is selected and none was toggled", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [null, null],
      next: [placed(CHARACTER.heir, 260, 10)],
      previous: [placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toBeNull();
  });

  it("keeps the view in place when the selected character was not on the map before", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.heir],
      next: [placed(CHARACTER.lord, 900, 700), placed(CHARACTER.heir, 260, 10)],
      previous: [placed(CHARACTER.lord, 0, 0)],
    });

    expect(shift).toBeNull();
  });

  it("keeps the view in place when the selected character left the map", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.heir],
      next: [placed(CHARACTER.lord, 900, 700)],
      previous: [placed(CHARACTER.lord, 0, 0), placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toBeNull();
  });

  it("keeps the view in place when the selected character stayed where it was", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.heir],
      next: [placed(CHARACTER.lord, 900, 700), placed(CHARACTER.heir, 100, 40)],
      previous: [placed(CHARACTER.lord, 0, 0), placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toBeNull();
  });

  it("holds the toggled character in place when no character is selected", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [null, CHARACTER.lord],
      next: [placed(CHARACTER.lord, 50, 70), placed(CHARACTER.heir, 260, 10)],
      previous: [placed(CHARACTER.lord, 20, 100), placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toEqual({ x: 30, y: -30 });
  });

  it("holds the toggled character in place when the selected one left the map", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.ward, CHARACTER.lord],
      next: [placed(CHARACTER.lord, 50, 70)],
      previous: [placed(CHARACTER.lord, 20, 100), placed(CHARACTER.ward, 100, 40)],
    });

    expect(shift).toEqual({ x: 30, y: -30 });
  });

  it("holds the selected character rather than the toggled one when both stay on the map", () => {
    const shift = toGenealogyAnchorShift({
      anchorIds: [CHARACTER.heir, CHARACTER.lord],
      next: [placed(CHARACTER.lord, 50, 70), placed(CHARACTER.heir, 260, 10)],
      previous: [placed(CHARACTER.lord, 20, 100), placed(CHARACTER.heir, 100, 40)],
    });

    expect(shift).toEqual({ x: 160, y: -30 });
  });
});

function placed(id: string, x: number, y: number): GraphSceneFlowNode {
  return { data: {}, id, position: { x, y }, type: GRAPH_SCENE_FLOW.genealogyNode };
}
