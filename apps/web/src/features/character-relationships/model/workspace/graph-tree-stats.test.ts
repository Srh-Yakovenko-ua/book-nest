import type { BookFamilyTreeView, FamilyTreeGraphView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphWorkspaceParams } from "./graph-workspace-params";
import type { GraphWorkspaceSceneData } from "./graph-workspace-request";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "./graph-genealogy-scene";
import { EMPTY_NETWORK_EXPANSION } from "./graph-network-scene";
import { EMPTY_PERSON_EXPANSION } from "./graph-person-scene";
import { TREE_SCENE } from "./graph-tree-scene";
import { toGraphTreeStats } from "./graph-tree-stats";
import { buildGraphWorkspacePresentation } from "./graph-workspace-presentation";

const KIN = { child: "child", parent: "parent", root: "root" } as const;

const KIN_EDGE = {
  child: makeRelationshipGraphEdge({
    id: "root-parent-of-child",
    source: KIN.root,
    target: KIN.child,
    type: "biological_parent_of",
  }),
  childGuardian: makeRelationshipGraphEdge({
    id: "root-guardian-of-child",
    source: KIN.root,
    target: KIN.child,
    type: "guardian_of",
  }),
  parent: makeRelationshipGraphEdge({
    id: "parent-parent-of-root",
    source: KIN.parent,
    target: KIN.root,
    type: "biological_parent_of",
  }),
  parentGuardian: makeRelationshipGraphEdge({
    id: "parent-guardian-of-root",
    source: KIN.parent,
    target: KIN.root,
    type: "guardian_of",
  }),
};

const BRANCH: FamilyTreeGraphView = {
  ancestors: 1,
  descendants: 1,
  diagnostics: [],
  edges: Object.values(KIN_EDGE),
  focusCharacterId: KIN.root,
  graphVersion: "tree-v1",
  hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
  lineage: [
    {
      childId: KIN.root,
      kind: "biological",
      parentId: KIN.parent,
      relationshipId: KIN_EDGE.parent.id,
    },
    {
      childId: KIN.child,
      kind: "biological",
      parentId: KIN.root,
      relationshipId: KIN_EDGE.child.id,
    },
  ],
  nodes: Object.values(KIN).map((id) => makeRelationshipGraphNode({ id })),
  projection: "family_tree",
  updatedAt: null,
};

const GENEALOGY: BookFamilyTreeView = {
  diagnostics: [],
  edges: BRANCH.edges,
  graphVersion: "genealogy-v1",
  hiddenContent: BRANCH.hiddenContent,
  houses: [],
  lineage: BRANCH.lineage,
  nodes: BRANCH.nodes,
  scope: "book",
  updatedAt: null,
};

const TREE_PARAMS: GraphWorkspaceParams = {
  categories: [],
  characterId: KIN.root,
  depth: 1,
  from: null,
  lines: "primary",
  networkFocus: null,
  networkGroup: "group",
  path: false,
  personMode: "map",
  to: null,
  treeDown: 2,
  treeLinks: ["marriages", "siblings", "guardians", "distant"],
  treeScope: "branch",
  treeUp: 2,
  types: [],
  view: "tree",
};

describe("toGraphTreeStats", () => {
  it("shows no stats when the family tree failed to load", () => {
    const presentation = presentationOf({ data: { kind: "tree", tree: BRANCH } });
    const stats = toGraphTreeStats({ isError: true, presentation });

    expect(stats).toBeNull();
  });

  it("shows the stats as loading until the family tree arrives", () => {
    const presentation = null;
    const stats = toGraphTreeStats({ isError: false, presentation });

    expect(stats).toEqual({ kind: "loading" });
  });

  it.each<{ data: GraphWorkspaceSceneData; label: string; params: GraphWorkspaceParams }>([
    {
      data: { graph: makeRelationshipGraph(), kind: "graph" },
      label: "a person map",
      params: { ...TREE_PARAMS, characterId: RELATIONSHIP_FIXTURE.geralt.id, view: "person" },
    },
    {
      data: { graph: makeRelationshipGraph(), kind: "graph" },
      label: "the whole network",
      params: { ...TREE_PARAMS, characterId: null, view: "network" },
    },
    {
      data: { genealogy: GENEALOGY, kind: "genealogy" },
      label: "the whole genealogy",
      params: { ...TREE_PARAMS, characterId: null, treeScope: "full" },
    },
  ])("shows no stats for $label", ({ data, params }) => {
    const presentation = presentationOf({ data, params });
    expect(presentation?.empty).toBeNull();

    const stats = toGraphTreeStats({ isError: false, presentation });

    expect(stats).toBeNull();
  });

  it("shows no stats once the branch has nothing but its central character", () => {
    const presentation = presentationOf({
      data: { kind: "tree", tree: { ...BRANCH, edges: [], lineage: [] } },
    });
    expect(presentation?.empty).toBe("treeRootOnly");

    const stats = toGraphTreeStats({ isError: false, presentation });

    expect(stats).toBeNull();
  });

  it("counts the drawn characters, the linked pairs and every relationship between them", () => {
    const presentation = presentationOf({ data: { kind: "tree", tree: BRANCH } });

    expect(toGraphTreeStats({ isError: false, presentation })).toEqual({
      kind: "ready",
      totals: { characters: 3, pairs: 2, relationships: 4 },
    });
  });
});

function presentationOf({
  data,
  params = TREE_PARAMS,
}: {
  data: GraphWorkspaceSceneData;
  params?: GraphWorkspaceParams;
}) {
  return buildGraphWorkspacePresentation({
    data,
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    network: EMPTY_NETWORK_EXPANSION,
    networkFocus: null,
    params,
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
}
