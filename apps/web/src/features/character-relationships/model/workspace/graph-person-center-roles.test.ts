import type { CharacterGraphEdgeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import { toGraphConnections } from "./graph-connections";
import { toGraphPersonCenterRoles } from "./graph-person-center-roles";

const CHARACTER = {
  arya: "a1a1a1a1-0000-4000-8000-000000000001",
  catelyn: "c1c1c1c1-0000-4000-8000-000000000001",
  jon: "b1b1b1b1-0000-4000-8000-000000000001",
  rickon: "d2d2d2d2-0000-4000-8000-000000000002",
  robb: "d1d1d1d1-0000-4000-8000-000000000001",
  sansa: "f1f1f1f1-0000-4000-8000-000000000001",
} as const;

const RELATIONSHIP = {
  aryaParent: "e1e1e1e1-0000-4000-8000-000000000001",
  jonHidden: "e2e2e2e2-0000-4000-8000-000000000002",
  robbSibling: "e3e3e3e3-0000-4000-8000-000000000003",
  sansaGuardian: "e5e5e5e5-0000-4000-8000-000000000005",
  sansaParent: "e4e4e4e4-0000-4000-8000-000000000004",
} as const;

const CATELYN_PARENT_OF_ARYA = makeRelationshipGraphEdge({
  id: RELATIONSHIP.aryaParent,
  source: CHARACTER.catelyn,
  target: CHARACTER.arya,
  type: "biological_parent_of",
});

function rolesAroundCatelyn(edges: readonly CharacterGraphEdgeView[]) {
  return toGraphPersonCenterRoles({
    connections: toGraphConnections(edges),
    edges,
    rootId: CHARACTER.catelyn,
  });
}

describe("toGraphPersonCenterRoles", () => {
  it("names the neighbour by the role it plays for the centre", () => {
    const roles = rolesAroundCatelyn([CATELYN_PARENT_OF_ARYA]);

    expect(roles.get(CHARACTER.arya)?.roles).toEqual([
      {
        category: "family",
        direction: "otherToSelected",
        edgeId: RELATIONSHIP.aryaParent,
        kind: "visible",
        manualLabel: null,
        type: "biological_child_of",
      },
    ]);
  });

  it("leaves out a neighbour whose relationships with the centre are all hidden", () => {
    const hidden = makeRelationshipGraphEdge({
      category: null,
      id: RELATIONSHIP.jonHidden,
      source: CHARACTER.catelyn,
      target: CHARACTER.jon,
      type: null,
      typeHidden: true,
    });

    const roles = rolesAroundCatelyn([CATELYN_PARENT_OF_ARYA, hidden]);

    expect([...roles.keys()]).toEqual([CHARACTER.arya]);
  });

  it("keeps the hidden role of a mixed pair without its type", () => {
    const parent = makeRelationshipGraphEdge({
      id: RELATIONSHIP.sansaParent,
      source: CHARACTER.catelyn,
      target: CHARACTER.sansa,
      type: "biological_parent_of",
    });
    const hidden = makeRelationshipGraphEdge({
      id: RELATIONSHIP.sansaGuardian,
      source: CHARACTER.catelyn,
      target: CHARACTER.sansa,
      type: "guardian_of",
      typeHidden: true,
    });

    const roles = rolesAroundCatelyn([parent, hidden]);

    expect(roles.get(CHARACTER.sansa)?.roles).toEqual([
      {
        category: "family",
        direction: "otherToSelected",
        edgeId: RELATIONSHIP.sansaParent,
        kind: "visible",
        manualLabel: null,
        type: "biological_child_of",
      },
      { edgeId: RELATIONSHIP.sansaGuardian, kind: "hidden" },
    ]);
  });

  it("leaves out pairs that do not touch the centre", () => {
    const siblings = makeRelationshipGraphEdge({
      directionality: "symmetric",
      id: RELATIONSHIP.robbSibling,
      source: CHARACTER.robb,
      target: CHARACTER.rickon,
      type: "sibling_of",
    });

    const roles = rolesAroundCatelyn([CATELYN_PARENT_OF_ARYA, siblings]);

    expect([...roles.keys()]).toEqual([CHARACTER.arya]);
  });
});
