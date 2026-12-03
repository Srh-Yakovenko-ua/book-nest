import type { BookFamilyTreeView, FamilyTreeLineageView, RelationshipType } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GenealogyRelativeGroup } from "./graph-genealogy-relatives";
import type { TreeEdgeEntry, TreeOptionKey } from "./graph-tree-scene";

import { makeRelationshipGraphEdge, makeRelationshipGraphNode } from "../relationships.fixtures";
import { toGenealogyRelativeGroups } from "./graph-genealogy-relatives";
import { buildGenealogyScene } from "./graph-genealogy-scene";
import { TREE_SCENE } from "./graph-tree-scene";

const CHARACTER = {
  aegon: "c0c0c0c0-0000-4000-8000-000000000021",
  aegonLowercase: "c0c0c0c0-0000-4000-8000-000000000020",
  arya: "c0c0c0c0-0000-4000-8000-000000000012",
  bran: "c0c0c0c0-0000-4000-8000-000000000011",
  cersei: "c0c0c0c0-0000-4000-8000-000000000013",
  cousin: "c0c0c0c0-0000-4000-8000-000000000008",
  daughter: "c0c0c0c0-0000-4000-8000-000000000003",
  father: "c0c0c0c0-0000-4000-8000-000000000002",
  formerWife: "c0c0c0c0-0000-4000-8000-000000000005",
  guardian: "c0c0c0c0-0000-4000-8000-000000000007",
  rival: "c0c0c0c0-0000-4000-8000-000000000009",
  sister: "c0c0c0c0-0000-4000-8000-000000000006",
  stranger: "c0c0c0c0-0000-4000-8000-000000000010",
  subject: "c0c0c0c0-0000-4000-8000-000000000001",
  wife: "c0c0c0c0-0000-4000-8000-000000000004",
} as const;

const NAME_BY_ID = new Map<string, string>([
  [CHARACTER.aegon, "Aegon"],
  [CHARACTER.aegonLowercase, "aegon"],
  [CHARACTER.arya, "Arya"],
  [CHARACTER.bran, "bran"],
  [CHARACTER.cersei, "Cersei"],
  [CHARACTER.cousin, "Brandon"],
  [CHARACTER.daughter, "Sansa"],
  [CHARACTER.father, "Rickard"],
  [CHARACTER.formerWife, "Ashara"],
  [CHARACTER.guardian, "Jon Arryn"],
  [CHARACTER.rival, "Robert"],
  [CHARACTER.sister, "Lyanna"],
  [CHARACTER.stranger, "Hodor"],
  [CHARACTER.subject, "Eddard"],
  [CHARACTER.wife, "Catelyn"],
]);

const COLLAPSED = {
  coParent: "d1d1d1d1-0000-4000-8000-000000000002",
  firstChild: "d1d1d1d1-0000-4000-8000-000000000003",
  parent: "d1d1d1d1-0000-4000-8000-000000000001",
  secondChild: "d1d1d1d1-0000-4000-8000-000000000004",
} as const;

describe("toGenealogyRelativeGroups", () => {
  it("lists the other side of a lineage link where the character is the child as a parent", () => {
    const groups = groupsOf([lineage({ childId: CHARACTER.subject, parentId: CHARACTER.father })]);

    expect(idsByGroup(groups)).toEqual([["parents", [CHARACTER.father]]]);
  });

  it("lists the other side of a lineage link where the character is the parent as a child", () => {
    const groups = groupsOf([
      lineage({ childId: CHARACTER.daughter, parentId: CHARACTER.subject }),
    ]);

    expect(idsByGroup(groups)).toEqual([["children", [CHARACTER.daughter]]]);
  });

  it("reads the parent from the lineage link even when the relation points from the child", () => {
    const childOf: TreeEdgeEntry = {
      childId: CHARACTER.subject,
      edge: makeRelationshipGraphEdge({
        id: "biological_child_of:subject:father",
        source: CHARACTER.subject,
        target: CHARACTER.father,
        type: "biological_child_of",
      }),
      kind: "lineage",
      lineageKind: "biological",
      parentId: CHARACTER.father,
    };

    expect(idsByGroup(groupsOf([childOf]))).toEqual([["parents", [CHARACTER.father]]]);
  });

  it("lists marriages and former unions together as spouses", () => {
    const groups = groupsOf([
      auxiliary({ group: "marriages", otherId: CHARACTER.wife, type: "spouse_of" }),
      auxiliary({ group: "exUnions", otherId: CHARACTER.formerWife, type: "ex_spouse_of" }),
    ]);

    expect(idsByGroup(groups)).toEqual([["spouses", [CHARACTER.formerWife, CHARACTER.wife]]]);
  });

  it("lists siblings as brothers and sisters", () => {
    const groups = groupsOf([
      auxiliary({ group: "siblings", otherId: CHARACTER.sister, type: "sibling_of" }),
    ]);

    expect(idsByGroup(groups)).toEqual([["siblings", [CHARACTER.sister]]]);
  });

  it("lists distant and conflicting links as relatives, and wards under guardianship", () => {
    const groups = groupsOf([
      auxiliary({ group: "guardians", otherId: CHARACTER.guardian, type: "guardian_of" }),
      auxiliary({ group: "distant", otherId: CHARACTER.cousin, type: "relative_of" }),
      conflict(CHARACTER.rival),
    ]);

    expect(idsByGroup(groups)).toEqual([
      ["relatives", [CHARACTER.cousin, CHARACTER.rival]],
      ["guardianship", [CHARACTER.guardian]],
    ]);
  });

  it("marks a conflicting link as a diagnostic role", () => {
    const groups = groupsOf([conflict(CHARACTER.rival)]);

    expect(groups.flatMap((group) => group.members.map((member) => member.roles))).toEqual([
      [
        {
          category: "family",
          direction: "otherToSelected",
          edgeId: `conflict:${CHARACTER.subject}:${CHARACTER.rival}`,
          kind: "diagnostic",
          manualLabel: null,
          type: "biological_parent_of",
        },
      ],
    ]);
  });

  it("orders the groups parents, children, siblings, spouses, relatives, guardianship", () => {
    const groups = groupsOf([
      auxiliary({ group: "guardians", otherId: CHARACTER.guardian, type: "guardian_of" }),
      conflict(CHARACTER.rival),
      auxiliary({ group: "siblings", otherId: CHARACTER.sister, type: "sibling_of" }),
      auxiliary({ group: "marriages", otherId: CHARACTER.wife, type: "spouse_of" }),
      lineage({ childId: CHARACTER.daughter, parentId: CHARACTER.subject }),
      lineage({ childId: CHARACTER.subject, parentId: CHARACTER.father }),
    ]);

    expect(groups.map((group) => group.id)).toEqual([
      "parents",
      "children",
      "siblings",
      "spouses",
      "relatives",
      "guardianship",
    ]);
  });

  it("leaves out the groups that have no relatives", () => {
    const groups = groupsOf([
      auxiliary({ group: "siblings", otherId: CHARACTER.sister, type: "sibling_of" }),
      lineage({ childId: CHARACTER.subject, parentId: CHARACTER.father }),
    ]);

    expect(groups.map((group) => group.id)).toEqual(["parents", "siblings"]);
  });

  it("lists a father who is also a guardian in parents and guardianship with both links", () => {
    const guardianOf: TreeEdgeEntry = {
      edge: makeRelationshipGraphEdge({
        id: `guardian_of:${CHARACTER.father}:${CHARACTER.subject}`,
        source: CHARACTER.father,
        target: CHARACTER.subject,
        type: "guardian_of",
      }),
      group: "guardians",
      kind: "auxiliary",
    };
    const groups = groupsOf([
      guardianOf,
      lineage({ childId: CHARACTER.subject, parentId: CHARACTER.father }),
    ]);

    const rolesByGroup = groups.map((group) => [
      group.id,
      group.members.map((member) => [
        member.otherId,
        member.roles.map((role) => (role.kind === "hidden" ? role.kind : role.type)),
      ]),
    ]);

    expect(rolesByGroup).toEqual([
      ["parents", [[CHARACTER.father, ["biological_parent_of", "guardian_of"]]]],
      ["guardianship", [[CHARACTER.father, ["guardian_of", "biological_parent_of"]]]],
    ]);
  });

  it("sorts the relatives of a group by name regardless of letter case", () => {
    const groups = groupsOf([
      lineage({ childId: CHARACTER.bran, parentId: CHARACTER.subject }),
      lineage({ childId: CHARACTER.cersei, parentId: CHARACTER.subject }),
      lineage({ childId: CHARACTER.arya, parentId: CHARACTER.subject }),
    ]);

    expect(idsByGroup(groups)).toEqual([
      ["children", [CHARACTER.arya, CHARACTER.bran, CHARACTER.cersei]],
    ]);
  });

  it("orders relatives with the same name by id", () => {
    const groups = groupsOf([
      auxiliary({ group: "siblings", otherId: CHARACTER.aegon, type: "sibling_of" }),
      auxiliary({ group: "siblings", otherId: CHARACTER.aegonLowercase, type: "sibling_of" }),
    ]);

    expect(idsByGroup(groups)).toEqual([["siblings", [CHARACTER.aegonLowercase, CHARACTER.aegon]]]);
  });

  it("ignores links between two other characters", () => {
    const groups = groupsOf([
      lineage({ childId: CHARACTER.daughter, parentId: CHARACTER.stranger }),
      auxiliary({ group: "marriages", otherId: CHARACTER.wife, type: "spouse_of" }),
    ]);

    expect(idsByGroup(groups)).toEqual([["spouses", [CHARACTER.wife]]]);
  });

  it("still lists the children a collapse hides from the map", () => {
    const scene = buildGenealogyScene({
      expansion: { collapsedIds: new Set([COLLAPSED.parent]) },
      options: TREE_SCENE.defaultOptions,
      tree: collapsibleTree(),
    });
    const groups = toGenealogyRelativeGroups({
      characterId: COLLAPSED.parent,
      entries: scene.reachableEntries,
      nameOf: (id) => id,
    });

    expect(idsByGroup(groups)).toEqual([
      ["children", [COLLAPSED.firstChild, COLLAPSED.secondChild]],
    ]);
  });
});

function auxiliary({
  group,
  otherId,
  type,
}: {
  group: TreeOptionKey;
  otherId: string;
  type: RelationshipType;
}): TreeEdgeEntry {
  return {
    edge: makeRelationshipGraphEdge({
      directionality: "symmetric",
      id: `${type}:${CHARACTER.subject}:${otherId}`,
      source: CHARACTER.subject,
      target: otherId,
      type,
    }),
    group,
    kind: "auxiliary",
  };
}

function collapsibleTree(): BookFamilyTreeView {
  const parentOf = [
    [COLLAPSED.parent, COLLAPSED.firstChild],
    [COLLAPSED.coParent, COLLAPSED.firstChild],
    [COLLAPSED.parent, COLLAPSED.secondChild],
    [COLLAPSED.coParent, COLLAPSED.secondChild],
  ] as const;
  const edges = parentOf.map(([parentId, childId], index) =>
    makeRelationshipGraphEdge({
      id: `e2e2e2e2-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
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
    houses: [],
    lineage: edges.map((edge): FamilyTreeLineageView => ({
      childId: edge.target,
      kind: "biological",
      parentId: edge.source,
      relationshipId: edge.id,
    })),
    nodes: Object.values(COLLAPSED).map((id) => makeRelationshipGraphNode({ id })),
    scope: "book",
    updatedAt: null,
  };
}

function conflict(otherId: string): TreeEdgeEntry {
  return {
    edge: makeRelationshipGraphEdge({
      id: `conflict:${CHARACTER.subject}:${otherId}`,
      source: otherId,
      target: CHARACTER.subject,
      type: "biological_parent_of",
    }),
    kind: "conflict",
  };
}

function groupsOf(entries: readonly TreeEdgeEntry[]): GenealogyRelativeGroup[] {
  return toGenealogyRelativeGroups({
    characterId: CHARACTER.subject,
    entries,
    nameOf: (id) => NAME_BY_ID.get(id) ?? id,
  });
}

function idsByGroup(groups: readonly GenealogyRelativeGroup[]) {
  return groups.map((group) => [group.id, group.members.map((member) => member.otherId)]);
}

function lineage({ childId, parentId }: { childId: string; parentId: string }): TreeEdgeEntry {
  return {
    childId,
    edge: makeRelationshipGraphEdge({
      id: `biological_parent_of:${parentId}:${childId}`,
      source: parentId,
      target: childId,
      type: "biological_parent_of",
    }),
    kind: "lineage",
    lineageKind: "biological",
    parentId,
  };
}
