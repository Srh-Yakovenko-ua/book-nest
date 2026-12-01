import { describe, expect, it } from "vitest";

import type { GraphPairTone } from "./graph-person-semantics";
import type { GraphPairStroke } from "./graph-person-strokes";

import { GRAPH_PERSON_LEGEND_ORDER, toGraphPersonLegendTones } from "./graph-person-legend-tones";

function strokeOf(tone: GraphPairTone, key = "k1"): GraphPairStroke {
  return { arrowTowardId: null, key, tone };
}

describe("GRAPH_PERSON_LEGEND_ORDER", () => {
  it("lists the eight categories first, then mixed and hidden pairs", () => {
    expect(GRAPH_PERSON_LEGEND_ORDER).toEqual([
      "family",
      "romantic",
      "social",
      "conflict",
      "mentorship",
      "hierarchy",
      "supernatural",
      "custom",
      "mixed",
      "masked",
    ]);
  });
});

describe("toGraphPersonLegendTones", () => {
  it("returns no tones when no lines are drawn", () => {
    expect(toGraphPersonLegendTones([])).toEqual([]);
  });

  it("returns no tones when every pair has no strokes", () => {
    expect(toGraphPersonLegendTones([[], []])).toEqual([]);
  });

  it("lists each tone drawn across all pairs once", () => {
    expect(
      toGraphPersonLegendTones([
        [strokeOf("family")],
        [strokeOf("conflict"), strokeOf("family", "k2")],
      ]),
    ).toEqual(["family", "conflict"]);
  });

  it("collapses repeated tones within one pair", () => {
    expect(
      toGraphPersonLegendTones([
        [strokeOf("romantic"), strokeOf("romantic", "k2"), strokeOf("romantic", "k3")],
      ]),
    ).toEqual(["romantic"]);
  });

  it("orders tones by the legend order, not by where they were drawn", () => {
    expect(
      toGraphPersonLegendTones([
        [strokeOf("custom")],
        [strokeOf("romantic")],
        [strokeOf("family")],
      ]),
    ).toEqual(["family", "romantic", "custom"]);
  });

  it("puts mixed and hidden pairs after every category", () => {
    expect(
      toGraphPersonLegendTones([
        [strokeOf("masked")],
        [strokeOf("mixed")],
        [strokeOf("supernatural")],
        [strokeOf("social")],
      ]),
    ).toEqual(["social", "supernatural", "mixed", "masked"]);
  });

  it("reads the strokes of a pair map straight from its values", () => {
    const strokesByPair = new Map<string, GraphPairStroke[]>([
      ["pair-1", [strokeOf("hierarchy")]],
      ["pair-2", [strokeOf("mentorship"), strokeOf("hierarchy", "k2")]],
    ]);

    expect(toGraphPersonLegendTones(strokesByPair.values())).toEqual(["mentorship", "hierarchy"]);
  });
});
