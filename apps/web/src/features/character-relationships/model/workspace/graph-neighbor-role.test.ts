import { describe, expect, it } from "vitest";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import { toGraphNeighborRoles } from "./graph-neighbor-role";

const CHARACTER = {
  aegon2: "a2a2a2a2-0000-4000-8000-000000000002",
  aegon3: "a3a3a3a3-0000-4000-8000-000000000003",
  aemma: "aeaeaeae-0000-4000-8000-000000000001",
  rhaenyra: "b1b1b1b1-0000-4000-8000-000000000001",
  stranger: "c1c1c1c1-0000-4000-8000-000000000001",
} as const;

const RELATIONSHIP = {
  distrust: "e1e1e1e1-0000-4000-8000-000000000001",
  parent: "e2e2e2e2-0000-4000-8000-000000000002",
} as const;

const RHAENYRA_PARENT_OF_AEGON3 = makeRelationshipGraphEdge({
  id: RELATIONSHIP.parent,
  source: CHARACTER.rhaenyra,
  target: CHARACTER.aegon3,
  type: "biological_parent_of",
});

const RHAENYRA_HALF_SIBLING_OF_AEGON2 = makeRelationshipGraphEdge({
  directionality: "symmetric",
  source: CHARACTER.rhaenyra,
  target: CHARACTER.aegon2,
  type: "half_sibling_of",
});

const RHAENYRA_DISTRUSTS_STRANGER = makeRelationshipGraphEdge({
  category: "social",
  source: CHARACTER.rhaenyra,
  target: CHARACTER.stranger,
  type: "distrusts",
});

describe("toGraphNeighborRoles", () => {
  it("names the target of a parent edge as the selected parent's child", () => {
    expect(
      toGraphNeighborRoles({ edges: [RHAENYRA_PARENT_OF_AEGON3], selectedId: CHARACTER.rhaenyra }),
    ).toEqual([{ category: "family", kind: "type", type: "biological_child_of" }]);
  });

  it("names the source of a parent edge as the selected child's parent", () => {
    expect(
      toGraphNeighborRoles({ edges: [RHAENYRA_PARENT_OF_AEGON3], selectedId: CHARACTER.aegon3 }),
    ).toEqual([{ category: "family", kind: "type", type: "biological_parent_of" }]);
  });

  it("names a parent pointing at the selected character as a parent", () => {
    const edge = makeRelationshipGraphEdge({
      source: CHARACTER.aemma,
      target: CHARACTER.rhaenyra,
      type: "biological_parent_of",
    });

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "family", kind: "type", type: "biological_parent_of" },
    ]);
  });

  it("uses the target's own label when the neighbour is the target", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "Син" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "family", kind: "label", text: "Син" },
    ]);
  });

  it("uses the source's own label when the neighbour is the source", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "Син" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.aegon3 })).toEqual([
      { category: "family", kind: "label", text: "Мати" },
    ]);
  });

  it("falls back to the inverse type when the neighbour's label is only whitespace", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "   " };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "family", kind: "type", type: "biological_child_of" },
    ]);
  });

  it("ignores the selected side's label on a symmetric edge and keeps the type", () => {
    const edge = { ...RHAENYRA_HALF_SIBLING_OF_AEGON2, sourceLabel: "Сестра" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "family", kind: "type", type: "half_sibling_of" },
    ]);
  });

  it("uses the neighbour's own label on a symmetric edge", () => {
    const edge = { ...RHAENYRA_HALF_SIBLING_OF_AEGON2, sourceLabel: "Сестра", targetLabel: "Брат" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "family", kind: "label", text: "Брат" },
    ]);
  });

  it("hides a hidden type even when the neighbour has a label", () => {
    const edge = {
      ...RHAENYRA_PARENT_OF_AEGON3,
      targetLabel: "Син",
      type: null,
      typeHidden: true,
    };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { kind: "hidden" },
    ]);
  });

  it("hides a typed role whose category is missing", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, category: null };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { kind: "hidden" },
    ]);
  });

  it("names the target of a type without an inverse by the target side of that type", () => {
    expect(
      toGraphNeighborRoles({
        edges: [RHAENYRA_DISTRUSTS_STRANGER],
        selectedId: CHARACTER.rhaenyra,
      }),
    ).toEqual([{ category: "social", kind: "targetSide", type: "distrusts" }]);
  });

  it("keeps the stored type for the source of a directed type without an inverse", () => {
    expect(
      toGraphNeighborRoles({
        edges: [RHAENYRA_DISTRUSTS_STRANGER],
        selectedId: CHARACTER.stranger,
      }),
    ).toEqual([{ category: "social", kind: "type", type: "distrusts" }]);
  });

  it("uses the target's own label over the target side of a type without an inverse", () => {
    const edge = { ...RHAENYRA_DISTRUSTS_STRANGER, targetLabel: "Підозрюваний" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "social", kind: "label", text: "Підозрюваний" },
    ]);
  });

  it("still names the target of a type with an inverse by the inverse type", () => {
    const edge = makeRelationshipGraphEdge({
      category: "mentorship",
      source: CHARACTER.rhaenyra,
      target: CHARACTER.stranger,
      type: "mentor_of",
    });

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { category: "mentorship", kind: "type", type: "pupil_of" },
    ]);
  });

  it("returns one role per edge of a pair in input order", () => {
    const distrust = makeRelationshipGraphEdge({
      category: "social",
      id: RELATIONSHIP.distrust,
      source: CHARACTER.aegon3,
      target: CHARACTER.rhaenyra,
      type: "distrusts",
    });

    expect(
      toGraphNeighborRoles({
        edges: [distrust, RHAENYRA_PARENT_OF_AEGON3],
        selectedId: CHARACTER.rhaenyra,
      }),
    ).toEqual([
      { category: "social", kind: "type", type: "distrusts" },
      { category: "family", kind: "type", type: "biological_child_of" },
    ]);
  });
});
