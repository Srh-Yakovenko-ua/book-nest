import { describe, expect, it } from "vitest";

import type { GraphNeighborTypedRole } from "./graph-neighbor-role";
import type { TreeEdgeEntry } from "./graph-tree-scene";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import {
  toGraphNeighborManualLabel,
  toGraphNeighborRoleKey,
  toGraphNeighborRoles,
  toGraphNeighborTreeRole,
} from "./graph-neighbor-role";

const CHARACTER = {
  aegon2: "a2a2a2a2-0000-4000-8000-000000000002",
  aegon3: "a3a3a3a3-0000-4000-8000-000000000003",
  aemma: "aeaeaeae-0000-4000-8000-000000000001",
  rhaenyra: "b1b1b1b1-0000-4000-8000-000000000001",
  stranger: "c1c1c1c1-0000-4000-8000-000000000001",
} as const;

const RELATIONSHIP = {
  distrust: "e1e1e1e1-0000-4000-8000-000000000001",
  grandparent: "e4e4e4e4-0000-4000-8000-000000000004",
  guardian: "e5e5e5e5-0000-4000-8000-000000000005",
  halfSibling: "e3e3e3e3-0000-4000-8000-000000000003",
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
  id: RELATIONSHIP.halfSibling,
  source: CHARACTER.rhaenyra,
  target: CHARACTER.aegon2,
  type: "half_sibling_of",
});

describe("toGraphNeighborRoles", () => {
  it("names the target of a parent edge as the selected parent's child", () => {
    expect(
      toGraphNeighborRoles({ edges: [RHAENYRA_PARENT_OF_AEGON3], selectedId: CHARACTER.rhaenyra }),
    ).toEqual([typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_child_of" })]);
  });

  it("names the source of a parent edge as the selected child's parent", () => {
    expect(
      toGraphNeighborRoles({ edges: [RHAENYRA_PARENT_OF_AEGON3], selectedId: CHARACTER.aegon3 }),
    ).toEqual([typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_parent_of" })]);
  });

  it("names a parent pointing at the selected character as a parent", () => {
    const edge = makeRelationshipGraphEdge({
      id: RELATIONSHIP.grandparent,
      source: CHARACTER.aemma,
      target: CHARACTER.rhaenyra,
      type: "biological_parent_of",
    });

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({ edgeId: RELATIONSHIP.grandparent, type: "biological_parent_of" }),
    ]);
  });

  it("names adoptive and step children by their own types", () => {
    const adoptive = { ...RHAENYRA_PARENT_OF_AEGON3, type: "adoptive_parent_of" as const };
    const step = {
      ...RHAENYRA_PARENT_OF_AEGON3,
      id: RELATIONSHIP.grandparent,
      type: "step_parent_of" as const,
    };

    expect(
      toGraphNeighborRoles({ edges: [adoptive, step], selectedId: CHARACTER.rhaenyra }),
    ).toEqual([
      typedRole({ edgeId: RELATIONSHIP.parent, type: "adoptive_child_of" }),
      typedRole({ edgeId: RELATIONSHIP.grandparent, type: "step_child_of" }),
    ]);
  });

  it("names the target of a guardian edge as the selected guardian's ward", () => {
    const edge = {
      ...RHAENYRA_PARENT_OF_AEGON3,
      id: RELATIONSHIP.guardian,
      type: "guardian_of" as const,
    };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({ edgeId: RELATIONSHIP.guardian, type: "ward_of" }),
    ]);
  });

  it("keeps the target's own label as the manual label beside the inverse type", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "Син" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({
        edgeId: RELATIONSHIP.parent,
        manualLabel: "Син",
        type: "biological_child_of",
      }),
    ]);
  });

  it("keeps the source's own label as the manual label beside the stored type", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "Син" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.aegon3 })).toEqual([
      typedRole({
        edgeId: RELATIONSHIP.parent,
        manualLabel: "Мати",
        type: "biological_parent_of",
      }),
    ]);
  });

  it("drops a manual label that is only whitespace", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Мати", targetLabel: "   " };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_child_of" }),
    ]);
  });

  it("ignores the selected side's label on a symmetric edge and keeps the type", () => {
    const edge = { ...RHAENYRA_HALF_SIBLING_OF_AEGON2, sourceLabel: "Сестра" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({
        direction: "symmetric",
        edgeId: RELATIONSHIP.halfSibling,
        type: "half_sibling_of",
      }),
    ]);
  });

  it("keeps the neighbour's own label on a symmetric edge as the manual label", () => {
    const edge = { ...RHAENYRA_HALF_SIBLING_OF_AEGON2, sourceLabel: "Сестра", targetLabel: "Брат" };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({
        direction: "symmetric",
        edgeId: RELATIONSHIP.halfSibling,
        manualLabel: "Брат",
        type: "half_sibling_of",
      }),
    ]);
  });

  it("reads the direction of a catalog type from the catalog, not from the edge", () => {
    const parent = { ...RHAENYRA_PARENT_OF_AEGON3, directionality: "symmetric" as const };
    const enemy = {
      ...RHAENYRA_HALF_SIBLING_OF_AEGON2,
      category: "conflict" as const,
      directionality: "directed" as const,
      type: "enemy_of" as const,
    };

    expect(
      toGraphNeighborRoles({ edges: [parent, enemy], selectedId: CHARACTER.rhaenyra }),
    ).toEqual([
      typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_child_of" }),
      typedRole({
        category: "conflict",
        direction: "symmetric",
        edgeId: RELATIONSHIP.halfSibling,
        type: "enemy_of",
      }),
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
      { edgeId: RELATIONSHIP.parent, kind: "hidden" },
    ]);
  });

  it("hides a typed role whose category is missing", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, category: null };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { edgeId: RELATIONSHIP.parent, kind: "hidden" },
    ]);
  });

  it("hides a role whose type is missing even when the edge is not flagged hidden", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, targetLabel: "Син", type: null };

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      { edgeId: RELATIONSHIP.parent, kind: "hidden" },
    ]);
  });

  it("keeps a directed type without an inverse as stored when the neighbour is the target", () => {
    const edge = makeRelationshipGraphEdge({
      category: "social",
      id: RELATIONSHIP.distrust,
      source: CHARACTER.rhaenyra,
      target: CHARACTER.stranger,
      type: "distrusts",
    });

    expect(toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra })).toEqual([
      typedRole({
        category: "social",
        direction: "selectedToOther",
        edgeId: RELATIONSHIP.distrust,
        type: "distrusts",
      }),
    ]);
  });

  it("names a symmetric custom role as symmetric from either end", () => {
    const edge = makeRelationshipGraphEdge({
      category: "custom",
      directionality: "symmetric",
      id: RELATIONSHIP.distrust,
      source: CHARACTER.rhaenyra,
      target: CHARACTER.stranger,
      type: "custom",
    });
    const role = typedRole({
      category: "custom",
      direction: "symmetric",
      edgeId: RELATIONSHIP.distrust,
      type: "custom",
    });

    expect(
      toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra }).concat(
        toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.stranger }),
      ),
    ).toEqual([role, role]);
  });

  it("reads a directed custom role by the end the selected character is on", () => {
    const edge = makeRelationshipGraphEdge({
      category: "custom",
      directionality: "directed",
      id: RELATIONSHIP.distrust,
      source: CHARACTER.rhaenyra,
      target: CHARACTER.stranger,
      type: "custom",
    });

    expect(
      toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.rhaenyra }).concat(
        toGraphNeighborRoles({ edges: [edge], selectedId: CHARACTER.stranger }),
      ),
    ).toEqual([
      typedRole({
        category: "custom",
        direction: "selectedToOther",
        edgeId: RELATIONSHIP.distrust,
        type: "custom",
      }),
      typedRole({
        category: "custom",
        direction: "otherToSelected",
        edgeId: RELATIONSHIP.distrust,
        type: "custom",
      }),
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
      typedRole({ category: "social", edgeId: RELATIONSHIP.distrust, type: "distrusts" }),
      typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_child_of" }),
    ]);
  });
});

describe("toGraphNeighborManualLabel", () => {
  it("returns the neighbour's side of the label without surrounding spaces", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "  Мати  ", targetLabel: "Син" };

    expect(toGraphNeighborManualLabel({ edge, selectedId: CHARACTER.aegon3 })).toBe("Мати");
  });

  it("returns no label for a masked edge even when it carries one", () => {
    const edge = { ...RHAENYRA_PARENT_OF_AEGON3, targetLabel: "Син", typeHidden: true };

    expect(toGraphNeighborManualLabel({ edge, selectedId: CHARACTER.rhaenyra })).toBeNull();
  });
});

describe("toGraphNeighborTreeRole", () => {
  it("names the adoptive parent when the selected character is the lineage child", () => {
    const entry: TreeEdgeEntry = {
      childId: CHARACTER.aegon3,
      edge: RHAENYRA_PARENT_OF_AEGON3,
      kind: "lineage",
      lineageKind: "adoptive",
      parentId: CHARACTER.rhaenyra,
    };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.aegon3 })).toEqual(
      typedRole({ edgeId: RELATIONSHIP.parent, type: "adoptive_parent_of" }),
    );
  });

  it("names the step child when the selected character is the lineage parent", () => {
    const entry: TreeEdgeEntry = {
      childId: CHARACTER.aegon3,
      edge: RHAENYRA_PARENT_OF_AEGON3,
      kind: "lineage",
      lineageKind: "step",
      parentId: CHARACTER.rhaenyra,
    };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.rhaenyra })).toEqual(
      typedRole({ edgeId: RELATIONSHIP.parent, type: "step_child_of" }),
    );
  });

  it("reads the lineage role from the link even when the edge points from the child", () => {
    const entry: TreeEdgeEntry = {
      childId: CHARACTER.aegon3,
      edge: makeRelationshipGraphEdge({
        id: RELATIONSHIP.parent,
        source: CHARACTER.aegon3,
        target: CHARACTER.rhaenyra,
        type: "biological_child_of",
      }),
      kind: "lineage",
      lineageKind: "biological",
      parentId: CHARACTER.rhaenyra,
    };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.rhaenyra })).toEqual(
      typedRole({ edgeId: RELATIONSHIP.parent, type: "biological_child_of" }),
    );
  });

  it("marks a conflicting lineage edge as a diagnostic role", () => {
    const entry: TreeEdgeEntry = { edge: RHAENYRA_PARENT_OF_AEGON3, kind: "conflict" };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.aegon3 })).toEqual(
      typedRole({
        edgeId: RELATIONSHIP.parent,
        kind: "diagnostic",
        type: "biological_parent_of",
      }),
    );
  });

  it("keeps a masked conflicting edge hidden", () => {
    const entry: TreeEdgeEntry = {
      edge: { ...RHAENYRA_PARENT_OF_AEGON3, type: null, typeHidden: true },
      kind: "conflict",
    };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.aegon3 })).toEqual({
      edgeId: RELATIONSHIP.parent,
      kind: "hidden",
    });
  });

  it("names an auxiliary entry like any other edge", () => {
    const entry: TreeEdgeEntry = {
      edge: { ...RHAENYRA_PARENT_OF_AEGON3, id: RELATIONSHIP.guardian, type: "guardian_of" },
      group: "guardians",
      kind: "auxiliary",
    };

    expect(toGraphNeighborTreeRole({ entry, selectedId: CHARACTER.aegon3 })).toEqual(
      typedRole({ edgeId: RELATIONSHIP.guardian, type: "guardian_of" }),
    );
  });
});

describe("toGraphNeighborRoleKey", () => {
  it("gives every masked role the same key", () => {
    expect([
      toGraphNeighborRoleKey({ edgeId: RELATIONSHIP.parent, kind: "hidden" }),
      toGraphNeighborRoleKey({ edgeId: RELATIONSHIP.guardian, kind: "hidden" }),
    ]).toEqual(["hidden", "hidden"]);
  });

  it("gives two edges with the same meaning the same key", () => {
    const keys = toGraphNeighborRoles({
      edges: [
        RHAENYRA_PARENT_OF_AEGON3,
        { ...RHAENYRA_PARENT_OF_AEGON3, id: RELATIONSHIP.grandparent },
      ],
      selectedId: CHARACTER.rhaenyra,
    }).map((role) => toGraphNeighborRoleKey(role));

    expect(new Set(keys).size).toBe(1);
  });

  it("tells apart two roles that share a manual label but mean different things", () => {
    const keys = toGraphNeighborRoles({
      edges: [
        { ...RHAENYRA_PARENT_OF_AEGON3, sourceLabel: "Опікунка" },
        {
          ...RHAENYRA_PARENT_OF_AEGON3,
          id: RELATIONSHIP.guardian,
          sourceLabel: "Опікунка",
          type: "guardian_of",
        },
      ],
      selectedId: CHARACTER.aegon3,
    }).map((role) => toGraphNeighborRoleKey(role));

    expect(new Set(keys).size).toBe(2);
  });

  it("tells apart the same one-way type read from either end", () => {
    const outgoing = makeRelationshipGraphEdge({
      category: "social",
      id: RELATIONSHIP.distrust,
      source: CHARACTER.rhaenyra,
      target: CHARACTER.stranger,
      type: "distrusts",
    });
    const incoming = {
      ...outgoing,
      id: RELATIONSHIP.grandparent,
      source: CHARACTER.stranger,
      target: CHARACTER.rhaenyra,
    };
    const keys = toGraphNeighborRoles({
      edges: [outgoing, incoming],
      selectedId: CHARACTER.rhaenyra,
    }).map((role) => toGraphNeighborRoleKey(role));

    expect(new Set(keys).size).toBe(2);
  });
});

function typedRole(
  role: Partial<GraphNeighborTypedRole> & Pick<GraphNeighborTypedRole, "edgeId" | "type">,
): GraphNeighborTypedRole {
  return {
    category: "family",
    direction: "otherToSelected",
    kind: "visible",
    manualLabel: null,
    ...role,
  };
}
