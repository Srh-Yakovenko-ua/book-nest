import type { FamilyTreeLineageKind, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { TreePairSemantics, TreePairStyle } from "./graph-tree-pairs";

import { toGraphTreeLegendKeys } from "./graph-tree-legend-keys";

function lineagePair(
  connectionId: string,
  kind: Nullable<FamilyTreeLineageKind>,
): TreePairSemantics {
  return {
    connectionId,
    entries: [],
    lineage:
      kind === null
        ? null
        : { childId: `${connectionId}-child`, kind, parentId: `${connectionId}-parent` },
    relationshipCount: 1,
    style: "lineage",
    styles: ["lineage"],
  };
}

function linkPair(
  connectionId: string,
  style: Exclude<TreePairStyle, "lineage">,
): TreePairSemantics {
  return { connectionId, entries: [], lineage: null, relationshipCount: 1, style, styles: [style] };
}

describe("toGraphTreeLegendKeys", () => {
  it.each([
    { expected: "biological", kind: "biological" },
    { expected: "adoptive", kind: "adoptive" },
    { expected: "step", kind: "step" },
    { expected: "biological", kind: null },
  ] as const)("keys a lineage pair of kind $kind as $expected", ({ expected, kind }) => {
    expect(toGraphTreeLegendKeys([lineagePair("pair-1", kind)])).toEqual([expected]);
  });

  it("collapses pairs that share a key into one", () => {
    expect(
      toGraphTreeLegendKeys([
        linkPair("pair-1", "marriages"),
        lineagePair("pair-2", "biological"),
        linkPair("pair-3", "marriages"),
        lineagePair("pair-4", null),
      ]),
    ).toEqual(["biological", "marriages"]);
  });

  it("follows the legend order whatever the order of the pairs", () => {
    expect(
      toGraphTreeLegendKeys([
        linkPair("pair-1", "conflict"),
        linkPair("pair-2", "distant"),
        linkPair("pair-3", "guardians"),
        linkPair("pair-4", "siblings"),
        linkPair("pair-5", "exUnions"),
        linkPair("pair-6", "marriages"),
        lineagePair("pair-7", "step"),
        lineagePair("pair-8", "adoptive"),
        lineagePair("pair-9", "biological"),
      ]),
    ).toEqual([
      "biological",
      "adoptive",
      "step",
      "marriages",
      "exUnions",
      "siblings",
      "guardians",
      "distant",
      "conflict",
    ]);
  });

  it("gives no keys for no pairs", () => {
    expect(toGraphTreeLegendKeys([])).toEqual([]);
  });

  it("keys a mixed set of pairs read from a pair map", () => {
    const pairsById = new Map(
      [
        linkPair("pair-1", "siblings"),
        lineagePair("pair-2", "adoptive"),
        linkPair("pair-3", "conflict"),
        linkPair("pair-4", "siblings"),
        lineagePair("pair-5", null),
      ].map((pair) => [pair.connectionId, pair] as const),
    );

    expect(toGraphTreeLegendKeys(pairsById.values())).toEqual([
      "biological",
      "adoptive",
      "siblings",
      "conflict",
    ]);
  });
});
