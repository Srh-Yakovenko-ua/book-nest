import type {
  CatalogRelationshipType,
  CharacterGraphEdgeView,
  CharacterGraphView,
  RelationshipType,
} from "@app/shared";

import { getInverseRelationshipType } from "@app/shared";
import { describe, expect, it } from "vitest";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { toGraphConnections } from "./graph-connections";
import { filterPersonGraphByRole } from "./graph-person-role-filter";

type InversePair = { backward: CatalogRelationshipType; forward: CatalogRelationshipType };

type Reached = { edges: string[]; nodes: string[] };

const INVERSE_PAIRS: InversePair[] = [
  { backward: "biological_child_of", forward: "biological_parent_of" },
  { backward: "adoptive_child_of", forward: "adoptive_parent_of" },
  { backward: "step_child_of", forward: "step_parent_of" },
  { backward: "ward_of", forward: "guardian_of" },
  { backward: "descendant_of", forward: "ancestor_of" },
  { backward: "betrayed_by", forward: "betrayed" },
  { backward: "hunted_by", forward: "hunts" },
  { backward: "protected_by", forward: "protector_of" },
  { backward: "patient_of", forward: "healer_of" },
  { backward: "employee_of", forward: "employer_of" },
  { backward: "servant_of", forward: "master_of" },
  { backward: "subject_of", forward: "rules_over" },
  { backward: "creation_of", forward: "creator_of" },
  { backward: "summoned_by", forward: "summoner_of" },
  { backward: "possessed_by", forward: "possesses" },
  { backward: "student_of", forward: "teacher_of" },
  { backward: "pupil_of", forward: "mentor_of" },
  { backward: "serves_under", forward: "commander_of" },
  { backward: "subordinate_of", forward: "leader_of" },
];

const SYMMETRIC_TYPES: CatalogRelationshipType[] = [
  "acquaintance_of",
  "ally_of",
  "best_friend_of",
  "blood_bonded_to",
  "companion_of",
  "enemy_of",
  "engaged_to",
  "ex_partner_of",
  "ex_spouse_of",
  "feud_with",
  "friend_of",
  "half_sibling_of",
  "magically_bonded_to",
  "member_of_same_group",
  "mutual_romantic_interest",
  "neighbor_of",
  "partner_of",
  "relative_of",
  "rival_of",
  "romantic_tension_with",
  "shares_body_with",
  "sibling_of",
  "soulmate_of",
  "spouse_of",
  "step_sibling_of",
  "twin_of",
];

const TYPES_WITHOUT_INVERSE: CatalogRelationshipType[] = [
  "clone_of",
  "distrusts",
  "opposes",
  "reincarnation_of",
  "romantic_interest_of",
  "trusted_by",
  "unrequited_love_for",
];

const PERSON = {
  child: "person-child",
  doubted: "person-doubted",
  doubter: "person-doubter",
  firstChild: "person-first-child",
  firstGrandchild: "person-first-grandchild",
  husband: "person-husband",
  parent: "person-parent",
  root: "person-root",
  rootParent: "person-root-parent",
  secondChild: "person-second-child",
  secondGrandchild: "person-second-grandchild",
  sibling: "person-sibling",
  wife: "person-wife",
} as const;

const SYMMETRIC = { directionality: "symmetric" } as const;

const EDGE = {
  childOf: relation("edge-child-of", PERSON.child, "biological_child_of", PERSON.parent),
  childrenSiblings: relation(
    "edge-siblings",
    PERSON.firstChild,
    "sibling_of",
    PERSON.secondChild,
    SYMMETRIC,
  ),
  custom: relation("edge-custom", PERSON.root, "custom", PERSON.firstChild, { category: "custom" }),
  distrust: relation("edge-distrust", PERSON.doubter, "distrusts", PERSON.doubted),
  firstChild: relation("edge-first-child", PERSON.root, "biological_parent_of", PERSON.firstChild),
  firstGrandchild: relation(
    "edge-first-grandchild",
    PERSON.firstChild,
    "biological_parent_of",
    PERSON.firstGrandchild,
  ),
  parentOf: relation("edge-parent-of", PERSON.parent, "biological_parent_of", PERSON.child),
  rootParent: relation("edge-root-parent", PERSON.rootParent, "biological_parent_of", PERSON.root),
  secondChild: relation(
    "edge-second-child",
    PERSON.secondChild,
    "biological_child_of",
    PERSON.root,
  ),
  secondGrandchild: relation(
    "edge-second-grandchild",
    PERSON.secondGrandchild,
    "biological_child_of",
    PERSON.secondChild,
  ),
  shortcut: relation("edge-shortcut", PERSON.root, "friend_of", PERSON.firstGrandchild, SYMMETRIC),
  sibling: relation("edge-sibling", PERSON.root, "sibling_of", PERSON.sibling, SYMMETRIC),
  siblingParent: relation(
    "edge-sibling-parent",
    PERSON.rootParent,
    "biological_parent_of",
    PERSON.sibling,
  ),
  spouse: relation("edge-spouse", PERSON.husband, "spouse_of", PERSON.wife, SYMMETRIC),
};

const FAMILY_GRAPH = graphOf(
  [
    PERSON.rootParent,
    PERSON.root,
    PERSON.sibling,
    PERSON.firstChild,
    PERSON.secondChild,
    PERSON.firstGrandchild,
    PERSON.secondGrandchild,
  ],
  [
    EDGE.rootParent,
    EDGE.siblingParent,
    EDGE.sibling,
    EDGE.firstChild,
    EDGE.secondChild,
    EDGE.firstGrandchild,
    EDGE.secondGrandchild,
  ],
);

describe("getInverseRelationshipType", () => {
  it.each(INVERSE_PAIRS)("swaps $forward and $backward", ({ backward, forward }) => {
    const inverse = {
      backward: getInverseRelationshipType(backward),
      forward: getInverseRelationshipType(forward),
    };

    expect(inverse).toEqual({ backward: forward, forward: backward });
  });

  it.each(SYMMETRIC_TYPES)("keeps the symmetric %s as its own inverse", (type) => {
    expect(getInverseRelationshipType(type)).toBe(type);
  });

  it.each(TYPES_WITHOUT_INVERSE)("gives %s no inverse", (type) => {
    expect(getInverseRelationshipType(type)).toBeNull();
  });
});

describe.each([
  { label: "stored as the parent of the child", record: EDGE.parentOf },
  { label: "stored as the child of the parent", record: EDGE.childOf },
])("filterPersonGraphByRole on a parent and child pair $label", ({ record }) => {
  const graph = graphOf([PERSON.parent, PERSON.child], [record]);

  it("reaches the child from the parent by biological child", () => {
    const reached = reachedFrom({ graph, rootId: PERSON.parent, types: ["biological_child_of"] });

    expect(reached).toEqual({ edges: [record.id], nodes: [PERSON.parent, PERSON.child] });
  });

  it("reaches nobody from the parent by biological parent", () => {
    const reached = reachedFrom({ graph, rootId: PERSON.parent, types: ["biological_parent_of"] });

    expect(reached).toEqual({ edges: [], nodes: [PERSON.parent] });
  });

  it("reaches the parent from the child by biological parent", () => {
    const reached = reachedFrom({ graph, rootId: PERSON.child, types: ["biological_parent_of"] });

    expect(reached).toEqual({ edges: [record.id], nodes: [PERSON.parent, PERSON.child] });
  });

  it("reaches nobody from the child by biological child", () => {
    const reached = reachedFrom({ graph, rootId: PERSON.child, types: ["biological_child_of"] });

    expect(reached).toEqual({ edges: [], nodes: [PERSON.child] });
  });
});

describe("filterPersonGraphByRole", () => {
  it("keeps the child once and joins both records of the pair into one connection", () => {
    const graph = graphOf([PERSON.parent, PERSON.child], [EDGE.parentOf, EDGE.childOf]);
    const result = filterPersonGraphByRole({
      depth: 1,
      edges: graph.edges,
      nodes: graph.nodes,
      rootId: PERSON.parent,
      types: ["biological_child_of"],
    });

    expect({
      connections: toGraphConnections(result.edges).map((connection) => connection.edgeIds),
      nodes: result.nodes.map((node) => node.id),
    }).toEqual({
      connections: [["edge-child-of", "edge-parent-of"]],
      nodes: [PERSON.parent, PERSON.child],
    });
  });

  it.each([PERSON.husband, PERSON.wife])("reaches the other spouse from %s", (rootId) => {
    const graph = graphOf([PERSON.husband, PERSON.wife], [EDGE.spouse]);

    const reached = reachedFrom({ graph, rootId, types: ["spouse_of"] });

    expect(reached).toEqual({ edges: ["edge-spouse"], nodes: [PERSON.husband, PERSON.wife] });
  });

  it.each<{ expected: Reached; label: string; rootId: string }>([
    {
      expected: { edges: ["edge-distrust"], nodes: [PERSON.doubter, PERSON.doubted] },
      label: "reaches the doubter from the distrusted character",
      rootId: PERSON.doubted,
    },
    {
      expected: { edges: [], nodes: [PERSON.doubter] },
      label: "reaches nobody from the doubter",
      rootId: PERSON.doubter,
    },
  ])("$label by distrusts", ({ expected, rootId }) => {
    const graph = graphOf([PERSON.doubter, PERSON.doubted], [EDGE.distrust]);

    expect(reachedFrom({ graph, rootId, types: ["distrusts"] })).toEqual(expected);
  });

  it.each<{ depth: number; expected: Reached }>([
    {
      depth: 1,
      expected: {
        edges: ["edge-first-child", "edge-second-child"],
        nodes: [PERSON.root, PERSON.firstChild, PERSON.secondChild],
      },
    },
    {
      depth: 2,
      expected: {
        edges: [
          "edge-first-child",
          "edge-second-child",
          "edge-first-grandchild",
          "edge-second-grandchild",
        ],
        nodes: [
          PERSON.root,
          PERSON.firstChild,
          PERSON.secondChild,
          PERSON.firstGrandchild,
          PERSON.secondGrandchild,
        ],
      },
    },
  ])("follows only biological children down for $depth steps", ({ depth, expected }) => {
    const types: RelationshipType[] = ["biological_child_of"];

    const reached = reachedFrom({ depth, graph: FAMILY_GRAPH, rootId: PERSON.root, types });

    expect(reached).toEqual(expected);
  });

  it("follows biological parents up for two steps and never down to the sibling", () => {
    const types: RelationshipType[] = ["biological_parent_of"];

    const reached = reachedFrom({ depth: 2, graph: FAMILY_GRAPH, rootId: PERSON.root, types });

    expect(reached).toEqual({
      edges: ["edge-root-parent"],
      nodes: [PERSON.rootParent, PERSON.root],
    });
  });

  it("drops a relationship between two reached characters when its type is not selected", () => {
    const graph = graphOf(
      [PERSON.root, PERSON.firstChild, PERSON.secondChild],
      [EDGE.firstChild, EDGE.secondChild, EDGE.childrenSiblings],
    );

    const reached = reachedFrom({ graph, rootId: PERSON.root, types: ["biological_child_of"] });

    expect(reached).toEqual({
      edges: ["edge-first-child", "edge-second-child"],
      nodes: [PERSON.root, PERSON.firstChild, PERSON.secondChild],
    });
  });

  it("does not let an unselected relationship shorten the way to a grandchild", () => {
    const graph = graphOf(
      [PERSON.root, PERSON.firstChild, PERSON.firstGrandchild],
      [EDGE.firstChild, EDGE.firstGrandchild, EDGE.shortcut],
    );

    const reached = reachedFrom({ graph, rootId: PERSON.root, types: ["biological_child_of"] });

    expect(reached).toEqual({
      edges: ["edge-first-child"],
      nodes: [PERSON.root, PERSON.firstChild],
    });
  });

  it("reaches a grandchild through its parent despite an unselected link to the root", () => {
    const graph = graphOf(
      [PERSON.root, PERSON.firstChild, PERSON.firstGrandchild],
      [EDGE.firstChild, EDGE.firstGrandchild, EDGE.shortcut],
    );

    const reached = reachedFrom({
      depth: 2,
      graph,
      rootId: PERSON.root,
      types: ["biological_child_of"],
    });

    expect(reached).toEqual({
      edges: ["edge-first-child", "edge-first-grandchild"],
      nodes: [PERSON.root, PERSON.firstChild, PERSON.firstGrandchild],
    });
  });

  it.each<{ label: string; mask: Partial<CharacterGraphEdgeView> }>([
    { label: "a hidden type", mask: { typeHidden: true } },
    { label: "no type", mask: { type: null } },
  ])("never follows a relationship with $label", ({ mask }) => {
    const graph = graphOf([PERSON.root, PERSON.firstChild], [{ ...EDGE.firstChild, ...mask }]);

    const reached = reachedFrom({ graph, rootId: PERSON.root, types: ["biological_child_of"] });

    expect(reached).toEqual({ edges: [], nodes: [PERSON.root] });
  });

  it.each([PERSON.root, PERSON.firstChild])("follows a custom relationship from %s", (rootId) => {
    const graph = graphOf([PERSON.root, PERSON.firstChild], [EDGE.custom]);

    const reached = reachedFrom({ graph, rootId, types: ["custom"] });

    expect(reached).toEqual({ edges: ["edge-custom"], nodes: [PERSON.root, PERSON.firstChild] });
  });

  it("returns the whole graph while no type is selected", () => {
    const graph = graphOf(
      [PERSON.root, PERSON.sibling, PERSON.firstChild, PERSON.firstGrandchild],
      [EDGE.sibling, EDGE.firstChild, EDGE.firstGrandchild],
    );

    const result = filterPersonGraphByRole({
      depth: 1,
      edges: graph.edges,
      nodes: graph.nodes,
      rootId: PERSON.root,
      types: [],
    });

    expect(result).toEqual({ edges: graph.edges, nodes: graph.nodes });
  });
});

function graphOf(ids: readonly string[], edges: CharacterGraphEdgeView[]): CharacterGraphView {
  return makeRelationshipGraph({
    edges,
    nodes: ids.map((id) => makeRelationshipGraphNode({ id })),
  });
}

function reachedFrom({
  depth = 1,
  graph,
  rootId,
  types,
}: {
  depth?: number;
  graph: CharacterGraphView;
  rootId: string;
  types: RelationshipType[];
}): Reached {
  const result = filterPersonGraphByRole({
    depth,
    edges: graph.edges,
    nodes: graph.nodes,
    rootId,
    types,
  });
  return {
    edges: result.edges.map((edge) => edge.id),
    nodes: result.nodes.map((node) => node.id),
  };
}

function relation(
  id: string,
  source: string,
  type: RelationshipType,
  target: string,
  overrides: Partial<CharacterGraphEdgeView> = {},
): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({ id, source, target, type, ...overrides });
}
