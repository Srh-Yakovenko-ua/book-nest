import type { CatalogRelationshipType, CharacterGraphEdgeView } from "@app/shared";

import { getRelationshipTypeCategory, getRelationshipTypeDirectionality } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { GraphNeighborGroup } from "./graph-neighbor-groups";
import type { GraphNeighborRole } from "./graph-neighbor-role";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import {
  toGraphNeighborGroups,
  toGraphNeighborRoleGroupId,
  toGraphNeighborStats,
} from "./graph-neighbor-groups";
import { toGraphNeighborRoles } from "./graph-neighbor-role";

type Pair = { edges: readonly CharacterGraphEdgeView[]; otherId: string };

const SELECTED = "selected";

const CHARACTER = {
  adoptiveFather: "adoptive-father",
  adoptiveSon: "adoptive-son",
  aegonLowercase: "aegon-b",
  aegonUppercase: "aegon-a",
  arya: "id-3",
  bran: "id-2",
  brother: "brother",
  cersei: "id-1",
  child: "child",
  cousin: "cousin",
  enemy: "enemy",
  father: "father",
  formerWife: "former-wife",
  friend: "friend",
  grandfather: "grandfather",
  grandson: "grandson",
  guardian: "guardian",
  halfSister: "half-sister",
  lord: "lord",
  lover: "lover",
  mentor: "mentor",
  rival: "rival",
  sister: "sister",
  soulmate: "soulmate",
  stepbrother: "stepbrother",
  stepdaughter: "stepdaughter",
  stepmother: "stepmother",
  stranger: "stranger",
  twin: "twin",
  ward: "ward",
  wife: "wife",
} as const;

const NAME_BY_ID = new Map<string, string>([
  [CHARACTER.aegonLowercase, "aegon"],
  [CHARACTER.aegonUppercase, "Aegon"],
  [CHARACTER.arya, "Arya"],
  [CHARACTER.bran, "bran"],
  [CHARACTER.cersei, "Cersei"],
]);

describe("toGraphNeighborGroups", () => {
  it("lists a parent whose edge points at the selected character among the parents", () => {
    const groups = groupsOf([link(CHARACTER.father, "biological_parent_of", SELECTED, "e1")]);

    expect(rolesByGroup(groups)).toEqual([
      ["parents", [[CHARACTER.father, ["biological_parent_of"]]]],
    ]);
  });

  it("lists the target of the selected character's parent edge among the children", () => {
    const groups = groupsOf([link(SELECTED, "biological_parent_of", CHARACTER.child, "e1")]);

    expect(rolesByGroup(groups)).toEqual([
      ["children", [[CHARACTER.child, ["biological_child_of"]]]],
    ]);
  });

  it("lists the target of the selected character's child edge among the parents", () => {
    const groups = groupsOf([link(SELECTED, "biological_child_of", CHARACTER.father, "e1")]);

    expect(rolesByGroup(groups)).toEqual([
      ["parents", [[CHARACTER.father, ["biological_parent_of"]]]],
    ]);
  });

  it("lists adoptive and step parents among the parents", () => {
    const groups = groupsOf([
      link(SELECTED, "step_child_of", CHARACTER.stepmother, "e1"),
      link(CHARACTER.adoptiveFather, "adoptive_parent_of", SELECTED, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      [
        "parents",
        [
          [CHARACTER.adoptiveFather, ["adoptive_parent_of"]],
          [CHARACTER.stepmother, ["step_parent_of"]],
        ],
      ],
    ]);
  });

  it("lists adoptive and step children among the children", () => {
    const groups = groupsOf([
      link(CHARACTER.stepdaughter, "step_child_of", SELECTED, "e1"),
      link(SELECTED, "adoptive_parent_of", CHARACTER.adoptiveSon, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      [
        "children",
        [
          [CHARACTER.adoptiveSon, ["adoptive_child_of"]],
          [CHARACTER.stepdaughter, ["step_child_of"]],
        ],
      ],
    ]);
  });

  it("lists a guardian and a ward under guardianship, not among the parents or children", () => {
    const groups = groupsOf([
      link(SELECTED, "guardian_of", CHARACTER.ward, "e1"),
      link(CHARACTER.guardian, "guardian_of", SELECTED, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      [
        "guardianship",
        [
          [CHARACTER.guardian, ["guardian_of"]],
          [CHARACTER.ward, ["ward_of"]],
        ],
      ],
    ]);
  });

  it("lists siblings, half siblings, step siblings and twins among the siblings", () => {
    const groups = groupsOf([
      link(SELECTED, "twin_of", CHARACTER.twin, "e1"),
      link(SELECTED, "sibling_of", CHARACTER.brother, "e2"),
      link(CHARACTER.stepbrother, "step_sibling_of", SELECTED, "e3"),
      link(SELECTED, "half_sibling_of", CHARACTER.halfSister, "e4"),
    ]);

    expect(membersByGroup(groups)).toEqual([
      [
        "siblings",
        [CHARACTER.brother, CHARACTER.halfSister, CHARACTER.stepbrother, CHARACTER.twin],
      ],
    ]);
  });

  it("lists spouses and former spouses among the spouses", () => {
    const groups = groupsOf([
      link(SELECTED, "spouse_of", CHARACTER.wife, "e1"),
      link(CHARACTER.formerWife, "ex_spouse_of", SELECTED, "e2"),
    ]);

    expect(membersByGroup(groups)).toEqual([["spouses", [CHARACTER.formerWife, CHARACTER.wife]]]);
  });

  it("lists ancestors, descendants and distant relatives among the relatives", () => {
    const groups = groupsOf([
      link(SELECTED, "ancestor_of", CHARACTER.grandson, "e1"),
      link(CHARACTER.grandfather, "ancestor_of", SELECTED, "e2"),
      link(SELECTED, "relative_of", CHARACTER.cousin, "e3"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      [
        "relatives",
        [
          [CHARACTER.cousin, ["relative_of"]],
          [CHARACTER.grandfather, ["ancestor_of"]],
          [CHARACTER.grandson, ["descendant_of"]],
        ],
      ],
    ]);
  });

  it("lists a custom role filed under family among the relatives", () => {
    const groups = groupsOf([
      makeRelationshipGraphEdge({
        category: "family",
        directionality: "symmetric",
        id: "e1",
        source: SELECTED,
        target: CHARACTER.cousin,
        type: "custom",
      }),
    ]);

    expect(rolesByGroup(groups)).toEqual([["relatives", [[CHARACTER.cousin, ["custom"]]]]]);
  });

  it("orders the groups by the catalog whatever the input order", () => {
    const groups = groupsOf([
      hiddenLink(CHARACTER.stranger, "e14"),
      link(SELECTED, "friend_of", CHARACTER.friend, "e08"),
      link(SELECTED, "biological_parent_of", CHARACTER.child, "e02"),
      link(CHARACTER.lord, "rules_over", SELECTED, "e11"),
      link(SELECTED, "relative_of", CHARACTER.cousin, "e05"),
      makeRelationshipGraphEdge({
        category: "custom",
        directionality: "directed",
        id: "e13",
        source: SELECTED,
        target: CHARACTER.rival,
        type: "custom",
      }),
      link(SELECTED, "enemy_of", CHARACTER.enemy, "e09"),
      link(SELECTED, "spouse_of", CHARACTER.wife, "e04"),
      link(CHARACTER.mentor, "mentor_of", SELECTED, "e10"),
      link(CHARACTER.guardian, "guardian_of", SELECTED, "e06"),
      link(SELECTED, "soulmate_of", CHARACTER.soulmate, "e12"),
      link(SELECTED, "sibling_of", CHARACTER.sister, "e03"),
      link(SELECTED, "partner_of", CHARACTER.lover, "e07"),
      link(CHARACTER.father, "biological_parent_of", SELECTED, "e01"),
    ]);

    expect(groups.map((group) => group.id)).toEqual([
      "parents",
      "children",
      "siblings",
      "spouses",
      "relatives",
      "guardianship",
      "romantic",
      "social",
      "conflict",
      "mentorship",
      "hierarchy",
      "supernatural",
      "custom",
      "masked",
    ]);
  });

  it("returns only the groups that have members", () => {
    const groups = groupsOf([
      link(SELECTED, "enemy_of", CHARACTER.enemy, "e1"),
      link(CHARACTER.father, "biological_parent_of", SELECTED, "e2"),
    ]);

    expect(groups.map((group) => group.id)).toEqual(["parents", "conflict"]);
  });

  it("files a one-way role without an inverse by category, read from the selected side", () => {
    const groups = groupsOf([link(SELECTED, "distrusts", CHARACTER.stranger, "e1")]);

    expect(groups.map((group) => [group.id, group.members.map((member) => member.roles)])).toEqual([
      [
        "social",
        [
          [
            {
              category: "social",
              direction: "selectedToOther",
              edgeId: "e1",
              kind: "visible",
              manualLabel: null,
              type: "distrusts",
            },
          ],
        ],
      ],
    ]);
  });

  it("keeps a parent with a manual label among the parents", () => {
    const groups = groupsOf([
      { ...link(CHARACTER.father, "biological_parent_of", SELECTED, "e1"), sourceLabel: "Ворог" },
    ]);

    expect(groups.map((group) => [group.id, group.members.map((member) => member.roles)])).toEqual([
      [
        "parents",
        [
          [
            {
              category: "family",
              direction: "otherToSelected",
              edgeId: "e1",
              kind: "visible",
              manualLabel: "Ворог",
              type: "biological_parent_of",
            },
          ],
        ],
      ],
    ]);
  });

  it("lists a former spouse who is also a sibling in both groups, own role first", () => {
    const groups = groupsOf([
      link(SELECTED, "sibling_of", CHARACTER.formerWife, "e1"),
      link(SELECTED, "ex_spouse_of", CHARACTER.formerWife, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["siblings", [[CHARACTER.formerWife, ["sibling_of", "ex_spouse_of"]]]],
      ["spouses", [[CHARACTER.formerWife, ["ex_spouse_of", "sibling_of"]]]],
    ]);
  });

  it("lists a brother who is also an enemy in both groups, own role first", () => {
    const groups = groupsOf([
      link(CHARACTER.brother, "enemy_of", SELECTED, "e1"),
      link(SELECTED, "sibling_of", CHARACTER.brother, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["siblings", [[CHARACTER.brother, ["sibling_of", "enemy_of"]]]],
      ["conflict", [[CHARACTER.brother, ["enemy_of", "sibling_of"]]]],
    ]);
  });

  it("lists an enemy who is also a rival once in conflict with both roles", () => {
    const groups = groupsOf([
      link(SELECTED, "enemy_of", CHARACTER.rival, "e2"),
      link(CHARACTER.rival, "rival_of", SELECTED, "e1"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["conflict", [[CHARACTER.rival, ["rival_of", "enemy_of"]]]],
    ]);
  });

  it("lists several edges of the same type to one character as one member", () => {
    const groups = groupsOf([
      link(SELECTED, "friend_of", CHARACTER.friend, "e1"),
      link(CHARACTER.friend, "friend_of", SELECTED, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["social", [[CHARACTER.friend, ["friend_of", "friend_of"]]]],
    ]);
  });

  it("orders the other roles of a member by catalog group, then by edge id", () => {
    const groups = groupsOf([
      link(SELECTED, "spouse_of", CHARACTER.brother, "e1"),
      link(SELECTED, "twin_of", CHARACTER.brother, "e4"),
      link(SELECTED, "enemy_of", CHARACTER.brother, "e3"),
      link(SELECTED, "sibling_of", CHARACTER.brother, "e2"),
    ]);

    expect(edgeIdsByGroup(groups)).toEqual([
      ["siblings", [["e2", "e4", "e1", "e3"]]],
      ["spouses", [["e1", "e2", "e4", "e3"]]],
      ["conflict", [["e3", "e2", "e4", "e1"]]],
    ]);
  });

  it("lists a character with a hidden and a visible edge in both groups", () => {
    const groups = groupsOf([
      hiddenLink(CHARACTER.stranger, "e1"),
      link(SELECTED, "friend_of", CHARACTER.stranger, "e2"),
    ]);

    expect(membersByGroup(groups)).toEqual([
      ["social", [CHARACTER.stranger]],
      ["masked", [CHARACTER.stranger]],
    ]);
  });

  it("puts a hidden role last outside the masked group and first inside it", () => {
    const groups = groupsOf([
      hiddenLink(CHARACTER.stranger, "e1"),
      link(SELECTED, "friend_of", CHARACTER.stranger, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["social", [[CHARACTER.stranger, ["friend_of", "hidden"]]]],
      ["masked", [[CHARACTER.stranger, ["hidden", "friend_of"]]]],
    ]);
  });

  it("lists a character linked only by hidden edges under masked alone", () => {
    const groups = groupsOf([
      hiddenLink(CHARACTER.stranger, "e1"),
      hiddenLink(CHARACTER.stranger, "e2"),
    ]);

    expect(rolesByGroup(groups)).toEqual([
      ["masked", [[CHARACTER.stranger, ["hidden", "hidden"]]]],
    ]);
  });

  it("never repeats an edge when two items name the same character", () => {
    const friendship = link(SELECTED, "friend_of", CHARACTER.friend, "e1");
    const enmity = link(SELECTED, "enemy_of", CHARACTER.friend, "e2");
    const rivalry = link(SELECTED, "rival_of", CHARACTER.friend, "e3");
    const groups = groupsOfPairs([
      { edges: [friendship, enmity], otherId: CHARACTER.friend },
      { edges: [enmity, rivalry], otherId: CHARACTER.friend },
    ]);

    expect(edgeIdsByGroup(groups)).toEqual([
      ["social", [["e1", "e2", "e3"]]],
      ["conflict", [["e2", "e3", "e1"]]],
    ]);
  });

  it("keys each member by its group and the other character", () => {
    const groups = groupsOf([
      link(SELECTED, "sibling_of", CHARACTER.formerWife, "e1"),
      link(SELECTED, "ex_spouse_of", CHARACTER.formerWife, "e2"),
    ]);

    expect(groups.flatMap((group) => group.members.map((member) => member.key))).toEqual([
      "siblings:former-wife",
      "spouses:former-wife",
    ]);
  });

  it("sorts the members of a group by name regardless of letter case", () => {
    const groups = groupsOf([
      link(SELECTED, "friend_of", CHARACTER.cersei, "e1"),
      link(SELECTED, "friend_of", CHARACTER.bran, "e2"),
      link(SELECTED, "friend_of", CHARACTER.arya, "e3"),
    ]);

    expect(membersByGroup(groups)).toEqual([
      ["social", [CHARACTER.arya, CHARACTER.bran, CHARACTER.cersei]],
    ]);
  });

  it("orders members whose names differ only in letter case by id", () => {
    const groups = groupsOf([
      link(SELECTED, "friend_of", CHARACTER.aegonLowercase, "e1"),
      link(SELECTED, "friend_of", CHARACTER.aegonUppercase, "e2"),
    ]);

    expect(membersByGroup(groups)).toEqual([
      ["social", [CHARACTER.aegonUppercase, CHARACTER.aegonLowercase]],
    ]);
  });

  it("lists every member of a large group", () => {
    const groups = groupsOf(
      Array.from({ length: 25 }, (_, index) =>
        link(SELECTED, "friend_of", `friend-${index}`, `friendship-${index}`),
      ),
    );

    expect(groups.map((group) => [group.id, group.members.length])).toEqual([["social", 25]]);
  });

  it("lists a character in every group it falls into, so members can outnumber characters", () => {
    const groups = groupsOfPairs(crowd());

    expect(groups.map((group) => [group.id, group.members.length])).toEqual([
      ["parents", 1],
      ["siblings", 1],
      ["guardianship", 1],
      ["social", 11],
      ["conflict", 1],
    ]);
  });

  it("returns no groups for no items", () => {
    expect(groupsOf([])).toEqual([]);
  });
});

describe("toGraphNeighborRoleGroupId", () => {
  it("files a diagnostic role among the relatives whatever its type", () => {
    expect(
      toGraphNeighborRoleGroupId({
        category: "family",
        direction: "otherToSelected",
        edgeId: "e1",
        kind: "diagnostic",
        manualLabel: null,
        type: "biological_parent_of",
      }),
    ).toBe("relatives");
  });

  it("files a custom type by its category", () => {
    expect(
      toGraphNeighborRoleGroupId({
        category: "hierarchy",
        direction: "selectedToOther",
        edgeId: "e1",
        kind: "visible",
        manualLabel: "Васал",
        type: "custom",
      }),
    ).toBe("hierarchy");
  });
});

describe("toGraphNeighborStats", () => {
  it("counts 13 characters and 15 relationships however many groups they fall into", () => {
    expect(
      toGraphNeighborStats({
        items: crowd(),
        otherIdOf: (pair) => pair.otherId,
        rolesOf: rolesOfPair,
      }),
    ).toEqual({ characterCount: 13, relationshipCount: 15 });
  });

  it("counts nothing for no items", () => {
    expect(
      toGraphNeighborStats<Pair>({
        items: [],
        otherIdOf: (pair) => pair.otherId,
        rolesOf: rolesOfPair,
      }),
    ).toEqual({ characterCount: 0, relationshipCount: 0 });
  });
});

function crowd(): Pair[] {
  const enmity = link(CHARACTER.brother, "enemy_of", SELECTED, "brother-enmity");
  const friendships = Array.from({ length: 11 }, (_, index) =>
    link(SELECTED, "friend_of", `friend-${index}`, `friendship-${index}`),
  );
  return [
    ...pairsOf([
      link(SELECTED, "sibling_of", CHARACTER.brother, "brother-sibling"),
      enmity,
      link(CHARACTER.father, "biological_parent_of", SELECTED, "father-parent"),
      link(CHARACTER.father, "guardian_of", SELECTED, "father-guardian"),
      ...friendships,
    ]),
    { edges: [enmity], otherId: CHARACTER.brother },
  ];
}

function edgeIdsByGroup(groups: readonly GraphNeighborGroup<Pair>[]) {
  return groups.map((group) => [
    group.id,
    group.members.map((member) => member.roles.map((role) => role.edgeId)),
  ]);
}

function groupsOf(edges: readonly CharacterGraphEdgeView[]): GraphNeighborGroup<Pair>[] {
  return groupsOfPairs(pairsOf(edges));
}

function groupsOfPairs(pairs: readonly Pair[]): GraphNeighborGroup<Pair>[] {
  return toGraphNeighborGroups({
    items: pairs,
    nameOf: (id) => NAME_BY_ID.get(id) ?? id,
    otherIdOf: (pair) => pair.otherId,
    rolesOf: rolesOfPair,
  });
}

function hiddenLink(otherId: string, id: string): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({
    category: null,
    id,
    source: otherId,
    target: SELECTED,
    type: null,
    typeHidden: true,
  });
}

function link(
  source: string,
  type: CatalogRelationshipType,
  target: string,
  id: string,
): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({
    category: getRelationshipTypeCategory(type),
    directionality: getRelationshipTypeDirectionality(type),
    id,
    source,
    target,
    type,
  });
}

function membersByGroup(groups: readonly GraphNeighborGroup<Pair>[]) {
  return groups.map((group) => [group.id, group.members.map((member) => member.otherId)]);
}

function pairsOf(edges: readonly CharacterGraphEdgeView[]): Pair[] {
  const edgesByOther = new Map<string, CharacterGraphEdgeView[]>();
  for (const edge of edges) {
    const otherId = edge.source === SELECTED ? edge.target : edge.source;
    edgesByOther.set(otherId, [...(edgesByOther.get(otherId) ?? []), edge]);
  }
  return [...edgesByOther].map(([otherId, list]) => ({ edges: list, otherId }));
}

function roleName(role: GraphNeighborRole): string {
  return role.kind === "hidden" ? role.kind : role.type;
}

function rolesByGroup(groups: readonly GraphNeighborGroup<Pair>[]) {
  return groups.map((group) => [
    group.id,
    group.members.map((member) => [member.otherId, member.roles.map((role) => roleName(role))]),
  ]);
}

function rolesOfPair(pair: Pair): GraphNeighborRole[] {
  return toGraphNeighborRoles({ edges: pair.edges, selectedId: SELECTED });
}
