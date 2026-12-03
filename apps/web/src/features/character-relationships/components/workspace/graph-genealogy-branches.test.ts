import type { BookFamilyTreeView, FamilyTreeLineageView } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { EMPTY_NETWORK_EXPANSION } from "../../model/workspace/graph-network-scene";
import { EMPTY_PERSON_EXPANSION } from "../../model/workspace/graph-person-scene";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import { toGenealogyBranches, toGenealogyHouseMarks } from "./graph-genealogy-branches";

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const MEMBER = {
  grandheir: "a1a1a1a1-0000-4000-8000-000000000003",
  heir: "a1a1a1a1-0000-4000-8000-000000000002",
  lord: "a1a1a1a1-0000-4000-8000-000000000001",
  matriarch: "b2b2b2b2-0000-4000-8000-000000000001",
  son: "b2b2b2b2-0000-4000-8000-000000000002",
} as const;

const HOUSE = {
  arryn: "f1f1f1f1-0000-4000-8000-000000000001",
  tully: "f1f1f1f1-0000-4000-8000-000000000002",
} as const;

describe("toGenealogyBranches", () => {
  it("keeps a house whose members a collapse hides, with no members to show", () => {
    const arryn = branchesWithLordCollapsed().find((branch) => branch.id === HOUSE.arryn);

    expect(arryn).toMatchObject({ kind: "house", memberIds: [] });
  });

  it("lists the shown members of a house", () => {
    const tully = branchesWithLordCollapsed().find((branch) => branch.id === HOUSE.tully);

    expect(tully?.memberIds).toEqual([MEMBER.matriarch]);
  });

  it("lists only the shown members of a family that a collapse cuts short", () => {
    const family = branchesWithLordCollapsed().find((branch) => branch.id === MEMBER.lord);

    expect(family?.memberIds).toEqual([MEMBER.lord]);
  });

  it("lists the houses first and then each family, the larger family first", () => {
    const kinds = branchesWithLordCollapsed().map((branch) => [branch.kind, branch.id]);

    expect(kinds).toEqual([
      ["house", HOUSE.arryn],
      ["house", HOUSE.tully],
      ["family", MEMBER.lord],
      ["family", MEMBER.matriarch],
    ]);
  });
});

function branchesWithLordCollapsed() {
  const presentation = buildGraphWorkspacePresentation({
    data: { genealogy: housesTree(), kind: "genealogy" },
    genealogy: { collapsedIds: new Set([MEMBER.lord]) },
    network: EMPTY_NETWORK_EXPANSION,
    networkFocus: null,
    params: loadGraphWorkspaceParams(new URLSearchParams({ treeScope: "full", view: "tree" })),
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
  if (presentation === null || presentation.genealogy === null) {
    throw new Error("no genealogy presentation");
  }
  const { genealogy } = presentation;
  return toGenealogyBranches({
    genealogy,
    houseMarks: toGenealogyHouseMarks(genealogy),
    t: translate,
  });
}

function housesTree(): BookFamilyTreeView {
  const parentOf = [
    [MEMBER.lord, MEMBER.heir],
    [MEMBER.heir, MEMBER.grandheir],
    [MEMBER.matriarch, MEMBER.son],
  ] as const;
  const edges = parentOf.map(([parentId, childId], index) =>
    makeRelationshipGraphEdge({
      id: `e3e3e3e3-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      source: parentId,
      target: childId,
      type: "biological_parent_of",
    }),
  );
  return {
    diagnostics: [],
    edges,
    graphVersion: "genealogy-v1",
    hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
    houses: [
      { groupType: "house", id: HOUSE.arryn, kind: "group", name: "House Arryn", size: 2 },
      { groupType: "house", id: HOUSE.tully, kind: "group", name: "House Tully", size: 1 },
    ],
    lineage: edges.map((edge): FamilyTreeLineageView => ({
      childId: edge.target,
      kind: "biological",
      parentId: edge.source,
      relationshipId: edge.id,
    })),
    nodes: [
      makeRelationshipGraphNode({ id: MEMBER.lord }),
      makeRelationshipGraphNode({ clusterId: HOUSE.arryn, id: MEMBER.heir }),
      makeRelationshipGraphNode({ clusterId: HOUSE.arryn, id: MEMBER.grandheir }),
      makeRelationshipGraphNode({ clusterId: HOUSE.tully, id: MEMBER.matriarch }),
      makeRelationshipGraphNode({ id: MEMBER.son }),
    ],
    scope: "book",
    updatedAt: null,
  };
}
