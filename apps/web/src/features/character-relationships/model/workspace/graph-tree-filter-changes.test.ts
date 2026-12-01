import { describe, expect, it } from "vitest";

import type { TreeOptions } from "./graph-tree-scene";

import { toTreeFilterChanges } from "./graph-tree-filter-changes";

const DEFAULT_OPTIONS: TreeOptions = {
  distant: true,
  exUnions: false,
  guardians: true,
  marriages: true,
  siblings: true,
};

describe("toTreeFilterChanges", () => {
  it("reports no change for the default links", () => {
    expect(toTreeFilterChanges(DEFAULT_OPTIONS)).toEqual([]);
  });

  it("reports siblings, guardians and other relatives as hidden when only marriages stay on", () => {
    expect(
      toTreeFilterChanges({
        distant: false,
        exUnions: false,
        guardians: false,
        marriages: true,
        siblings: false,
      }),
    ).toEqual([
      { direction: "hidden", key: "siblings" },
      { direction: "hidden", key: "guardians" },
      { direction: "hidden", key: "distant" },
    ]);
  });

  it("reports former marriages as shown once they are turned on", () => {
    expect(toTreeFilterChanges({ ...DEFAULT_OPTIONS, exUnions: true })).toEqual([
      { direction: "shown", key: "exUnions" },
    ]);
  });

  it("lists hidden and shown links together in the option order", () => {
    expect(
      toTreeFilterChanges({ ...DEFAULT_OPTIONS, distant: false, exUnions: true, marriages: false }),
    ).toEqual([
      { direction: "hidden", key: "marriages" },
      { direction: "hidden", key: "distant" },
      { direction: "shown", key: "exUnions" },
    ]);
  });

  it("reports every link on by default as hidden when all links are off", () => {
    expect(
      toTreeFilterChanges({
        distant: false,
        exUnions: false,
        guardians: false,
        marriages: false,
        siblings: false,
      }),
    ).toEqual([
      { direction: "hidden", key: "marriages" },
      { direction: "hidden", key: "siblings" },
      { direction: "hidden", key: "guardians" },
      { direction: "hidden", key: "distant" },
    ]);
  });
});
