import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphNeighborGroupsSnapshot } from "./graph-neighbor-group-state";
import type {
  GraphNeighborRowActivation,
  GraphPanelListMemory,
  GraphPanelListTarget,
} from "./graph-panel-list-memory";

import {
  toGraphPanelListActivated,
  toGraphPanelListBackId,
  toGraphPanelListMemory,
  toGraphPanelListTarget,
} from "./graph-panel-list-memory";

const SCOPE = JSON.stringify(["person", "reader-a"]);

const GROUPS: GraphNeighborGroupsSnapshot = {
  expanded: ["parents", "conflict"],
  preSearchExpanded: ["parents"],
  query: "bo",
};

const ACTIVATION: GraphNeighborRowActivation = {
  focus: { groupId: "conflict", rowKey: "conflict:boris" },
  otherId: "boris",
  scrollTop: 240,
  snapshot: GROUPS,
};

const TARGET = {
  anna: { id: "anna", kind: "character" },
  annaBoris: { id: "pair-anna-boris", kind: "connection" },
  annaClara: { id: "pair-anna-clara", kind: "connection" },
  clara: { id: "clara", kind: "character" },
} as const satisfies Record<string, GraphPanelListTarget>;

describe("toGraphPanelListActivated", () => {
  it("records the groups, the scroll offset, the focused row and the other character", () => {
    expect(activated()).toEqual({
      characterId: "anna",
      groups: GROUPS,
      opened: {
        connectionId: null,
        focus: { groupId: "conflict", rowKey: "conflict:boris" },
        scrollTop: 240,
      },
      scope: SCOPE,
      selectedOtherId: "boris",
    });
  });

  it("stores none of the role data that comes with the activated row", () => {
    const activation = { ...ACTIVATION, roles: ["Rival"] };

    const memory = toGraphPanelListActivated({ activation, characterId: "anna", scope: SCOPE });

    expect(memory).toEqual(activated());
  });
});

describe("toGraphPanelListMemory", () => {
  it("binds the pair opened from the activated row", () => {
    expect(bound()).toEqual({
      characterId: "anna",
      groups: GROUPS,
      opened: {
        connectionId: "pair-anna-boris",
        focus: { groupId: "conflict", rowKey: "conflict:boris" },
        scrollTop: 240,
      },
      scope: SCOPE,
      selectedOtherId: "boris",
    });
  });

  it("keeps the memory while the bound pair stays open", () => {
    const memory = bound();

    const kept = toGraphPanelListMemory({ memory, scope: SCOPE, target: TARGET.annaBoris });

    expect(kept).toEqual(memory);
  });

  it("drops the memory when another pair opens after the bound one", () => {
    const next = toGraphPanelListMemory({
      memory: bound(),
      scope: SCOPE,
      target: TARGET.annaClara,
    });

    expect(next).toBeNull();
  });

  it("drops the memory when the panel closes", () => {
    const next = toGraphPanelListMemory({ memory: bound(), scope: SCOPE, target: null });

    expect(next).toBeNull();
  });

  it("drops the memory when another character is selected", () => {
    const next = toGraphPanelListMemory({
      memory: activated(),
      scope: SCOPE,
      target: TARGET.clara,
    });

    expect(next).toBeNull();
  });

  it.each([
    { label: "the view", scope: JSON.stringify(["tree", "reader-a"]) },
    { label: "the reader scope", scope: JSON.stringify(["person", "reader-b"]) },
  ])("drops the memory when $label changes", ({ scope }) => {
    const next = toGraphPanelListMemory({ memory: bound(), scope, target: TARGET.annaBoris });

    expect(next).toBeNull();
  });

  it("keeps the groups and the highlighted row when the list owner is shown again", () => {
    const returned = toGraphPanelListMemory({ memory: bound(), scope: SCOPE, target: TARGET.anna });

    expect(returned).toMatchObject({
      characterId: "anna",
      groups: GROUPS,
      scope: SCOPE,
      selectedOtherId: "boris",
    });
  });

  it("drops the memory when a pair opens without a row after returning to the list owner", () => {
    const returned = toGraphPanelListMemory({ memory: bound(), scope: SCOPE, target: TARGET.anna });

    const next = toGraphPanelListMemory({
      memory: returned,
      scope: SCOPE,
      target: TARGET.annaClara,
    });

    expect(next).toBeNull();
  });

  it("remembers nothing without a stored memory", () => {
    const next = toGraphPanelListMemory({ memory: null, scope: SCOPE, target: TARGET.anna });

    expect(next).toBeNull();
  });
});

describe("toGraphPanelListBackId", () => {
  it("leads back to the list owner while the pair opened from its row is shown", () => {
    expect(toGraphPanelListBackId({ memory: bound(), target: TARGET.annaBoris })).toBe("anna");
  });

  it.each<{
    label: string;
    memory: () => Nullable<GraphPanelListMemory>;
    target: GraphPanelListTarget;
  }>([
    { label: "another pair is shown", memory: bound, target: TARGET.annaClara },
    { label: "the list owner itself is shown", memory: bound, target: TARGET.anna },
    { label: "the panel is closed", memory: bound, target: null },
    { label: "the opened pair is not bound yet", memory: activated, target: TARGET.annaBoris },
    { label: "nothing is remembered", memory: () => null, target: TARGET.annaBoris },
  ])("offers no way back when $label", ({ memory, target }) => {
    expect(toGraphPanelListBackId({ memory: memory(), target })).toBeNull();
  });
});

describe("toGraphPanelListTarget", () => {
  it.each<{
    expected: GraphPanelListTarget;
    input: { characterId?: string; connectionId?: string };
    label: string;
  }>([
    {
      expected: { id: "anna", kind: "character" },
      input: { characterId: "anna" },
      label: "a selected character",
    },
    {
      expected: { id: "pair-anna-boris", kind: "connection" },
      input: { connectionId: "pair-anna-boris" },
      label: "an opened pair",
    },
    { expected: null, input: {}, label: "a closed panel" },
  ])("targets $label", ({ expected, input }) => {
    expect(toGraphPanelListTarget(input)).toEqual(expected);
  });
});

function activated(): GraphPanelListMemory {
  return toGraphPanelListActivated({ activation: ACTIVATION, characterId: "anna", scope: SCOPE });
}

function bound(): Nullable<GraphPanelListMemory> {
  return toGraphPanelListMemory({ memory: activated(), scope: SCOPE, target: TARGET.annaBoris });
}
