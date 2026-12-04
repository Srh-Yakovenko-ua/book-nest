import { describe, expect, it } from "vitest";

import { makeRelationshipGraphEdge, RELATIONSHIP_FIXTURE } from "../relationships.fixtures";
import { toGraphPairConnector } from "./graph-pair-connector";

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const EDGE = {
  ally: makeRelationshipGraphEdge({
    category: "social",
    directionality: "symmetric",
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c01",
    type: "ally_of",
  }),
  ciriToGeralt: makeRelationshipGraphEdge({
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c02",
    source: ciri.id,
    target: geralt.id,
    type: "ward_of",
  }),
  geraltToCiri: makeRelationshipGraphEdge({ id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c03" }),
  hiddenType: makeRelationshipGraphEdge({
    category: null,
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c04",
    type: null,
    typeHidden: true,
  }),
  mentor: makeRelationshipGraphEdge({
    category: "mentorship",
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c05",
    type: "mentor_of",
  }),
  rival: makeRelationshipGraphEdge({
    category: "conflict",
    directionality: "symmetric",
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c06",
    type: "rival_of",
  }),
  unknownDirection: makeRelationshipGraphEdge({
    directionality: null,
    id: "6a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c07",
  }),
};

describe("toGraphPairConnector", () => {
  it.each([
    { edge: EDGE.geraltToCiri, sourceId: geralt.id, targetId: ciri.id },
    { edge: EDGE.ciriToGeralt, sourceId: ciri.id, targetId: geralt.id },
  ])("points from the source to the target of one directed edge", ({ edge, ...ends }) => {
    expect(toGraphPairConnector([edge])).toEqual({ kind: "directed", ...ends });
  });

  it("keeps the shared direction of several edges that agree", () => {
    expect(toGraphPairConnector([EDGE.geraltToCiri, EDGE.mentor])).toEqual({
      kind: "directed",
      sourceId: geralt.id,
      targetId: ciri.id,
    });
  });

  it.each([
    { edges: [EDGE.ally], label: "one mutual edge" },
    { edges: [EDGE.ally, EDGE.rival], label: "several mutual edges" },
  ])("is symmetric for $label", ({ edges }) => {
    expect(toGraphPairConnector(edges)).toEqual({ kind: "symmetric" });
  });

  it.each([
    { edges: [EDGE.hiddenType], label: "an edge of a hidden type" },
    { edges: [EDGE.unknownDirection], label: "an edge of unknown direction" },
    { edges: [EDGE.geraltToCiri, EDGE.ciriToGeralt], label: "edges in opposite directions" },
    { edges: [EDGE.geraltToCiri, EDGE.ally], label: "a directed and a mutual edge" },
    { edges: [EDGE.geraltToCiri, EDGE.hiddenType], label: "a directed and a masked edge" },
    { edges: [], label: "no edges" },
  ])("is neutral for $label", ({ edges }) => {
    expect(toGraphPairConnector(edges)).toEqual({ kind: "neutral" });
  });
});
