import type { CharacterGraphEdgeView, CharacterGraphNodeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { PersonExpansion } from "./graph-person-scene";

import { makeRelationshipGraphEdge, makeRelationshipGraphNode } from "../relationships.fixtures";
import { buildPersonScene, EMPTY_PERSON_EXPANSION, withPersonBranch } from "./graph-person-scene";

const CHARACTER = {
  child: "a0a0a0a0-0000-4000-8000-000000000005",
  grandchild: "a0a0a0a0-0000-4000-8000-000000000006",
  hub: "a0a0a0a0-0000-4000-8000-000000000002",
  left: "a0a0a0a0-0000-4000-8000-000000000003",
  right: "a0a0a0a0-0000-4000-8000-000000000004",
  root: "a0a0a0a0-0000-4000-8000-000000000001",
  sibling: "a0a0a0a0-0000-4000-8000-000000000007",
} as const;

describe("buildPersonScene", () => {
  it("shows the root alone when it has no relationships", () => {
    const scene = buildPersonScene({
      edges: [],
      expansion: EMPTY_PERSON_EXPANSION,
      nodes: toNodes([CHARACTER.root, CHARACTER.hub]),
      rootId: CHARACTER.root,
    });

    expect(scene?.nodes.map((node) => node.id)).toEqual([CHARACTER.root]);
  });

  it.each([
    { neighbours: 13, shown: 14 },
    { neighbours: 30, shown: 31 },
  ])("shows the root with all of its $neighbours neighbours", ({ neighbours, shown }) => {
    expect(starScene(neighbours, EMPTY_PERSON_EXPANSION)?.nodes).toHaveLength(shown);
  });

  it("shows every character of the second ring", () => {
    expect(hubScene(20, EMPTY_PERSON_EXPANSION)?.nodes).toHaveLength(22);
  });

  it("shows every character of the third ring", () => {
    const grandchildIds = characterIds(15);
    const scene = buildPersonScene({
      edges: toEdges([
        [CHARACTER.root, CHARACTER.hub],
        [CHARACTER.hub, CHARACTER.child],
        ...grandchildIds.map((id) => [CHARACTER.child, id] as const),
      ]),
      expansion: EMPTY_PERSON_EXPANSION,
      nodes: toNodes([CHARACTER.root, CHARACTER.hub, CHARACTER.child, ...grandchildIds]),
      rootId: CHARACTER.root,
    });

    expect(scene?.nodes).toHaveLength(18);
  });

  it("stays within the soft limit with sixty characters shown", () => {
    expect(starScene(59, EMPTY_PERSON_EXPANSION)?.overSoftLimit).toBe(false);
  });

  it("reports going over the soft limit with sixty-one characters shown", () => {
    expect(starScene(60, EMPTY_PERSON_EXPANSION)?.overSoftLimit).toBe(true);
  });

  it("reports no hidden characters per ring", () => {
    expect(hubScene(20, EMPTY_PERSON_EXPANSION)).not.toHaveProperty("hiddenByHop");
  });

  it("shows every next-ring neighbour of an expanded character", () => {
    const expansion = withPersonBranch({
      expansion: EMPTY_PERSON_EXPANSION,
      nodeId: CHARACTER.hub,
      state: "expanded",
    });

    expect(hubScene(9, expansion)?.nodes).toHaveLength(11);
  });

  it("hides the next-ring neighbours of a collapsed character", () => {
    const expansion = withPersonBranch({
      expansion: EMPTY_PERSON_EXPANSION,
      nodeId: CHARACTER.hub,
      state: "collapsed",
    });
    const scene = hubScene(2, expansion);

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.hub, CHARACTER.root]),
    );
  });

  it("offers a collapsed character for expanding with the size of its branch", () => {
    const expansion = withPersonBranch({
      expansion: EMPTY_PERSON_EXPANSION,
      nodeId: CHARACTER.hub,
      state: "collapsed",
    });

    expect(hubScene(20, expansion)?.branchById.get(CHARACTER.hub)).toEqual({
      size: 20,
      state: "collapsed",
    });
  });

  it("shows the whole next ring again once a collapsed character is expanded", () => {
    const collapsed = withPersonBranch({
      expansion: EMPTY_PERSON_EXPANSION,
      nodeId: CHARACTER.hub,
      state: "collapsed",
    });
    const expansion = withPersonBranch({
      expansion: collapsed,
      nodeId: CHARACTER.hub,
      state: "expanded",
    });

    expect(hubScene(20, expansion)?.nodes).toHaveLength(22);
  });

  it("gives a character reached from two neighbours to the more important one", () => {
    expect(diamondScene(EMPTY_PERSON_EXPANSION)?.ownerById.get(CHARACTER.hub)).toBe(
      CHARACTER.right,
    );
  });

  it("picks the owner by name when both neighbours rank the same", () => {
    const scene = diamondScene(EMPTY_PERSON_EXPANSION, {
      left: { displayName: "Boris", importance: "major" },
      right: { displayName: "Anna", importance: "major" },
    });

    expect(scene?.ownerById.get(CHARACTER.hub)).toBe(CHARACTER.right);
  });

  it("hides a character whose owner is collapsed even though another neighbour is open", () => {
    const scene = diamondScene(collapse(CHARACTER.right));

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("keeps every character shown when a neighbour that owns none is collapsed", () => {
    const scene = diamondScene(collapse(CHARACTER.left));

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.hub, CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("offers no branch on a neighbour that owns no character", () => {
    expect(diamondScene(collapse(CHARACTER.left))?.branchById.has(CHARACTER.left)).toBe(false);
  });

  it.each([
    { expansion: EMPTY_PERSON_EXPANSION, state: "expanded" },
    { expansion: collapse(CHARACTER.right), state: "collapsed" },
  ])("reports a one-character branch on the owner while $state", ({ expansion, state }) => {
    expect(diamondScene(expansion)?.branchById.get(CHARACTER.right)).toEqual({ size: 1, state });
  });

  it("counts every character a branch reaches in its size", () => {
    expect(chainScene(EMPTY_PERSON_EXPANSION)?.branchById.get(CHARACTER.hub)).toEqual({
      size: 3,
      state: "expanded",
    });
  });

  it("leaves a collapsed sub-branch out of the size of its owner", () => {
    expect(chainScene(collapse(CHARACTER.child))?.branchById.get(CHARACTER.hub)).toEqual({
      size: 2,
      state: "expanded",
    });
  });

  it("keeps the size of a collapsed sub-branch", () => {
    expect(chainScene(collapse(CHARACTER.child))?.branchById.get(CHARACTER.child)).toEqual({
      size: 1,
      state: "collapsed",
    });
  });

  it("restores the shown characters once a collapsed branch is expanded again", () => {
    const collapsed = collapse(CHARACTER.hub, collapse(CHARACTER.child));
    const expansion = withPersonBranch({
      expansion: collapsed,
      nodeId: CHARACTER.hub,
      state: "expanded",
    });

    expect(new Set(chainScene(expansion)?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.child, CHARACTER.hub, CHARACTER.root, CHARACTER.sibling]),
    );
  });

  it("offers no branch on the root", () => {
    expect(chainScene(EMPTY_PERSON_EXPANSION)?.branchById.has(CHARACTER.root)).toBe(false);
  });

  it("keeps a relationship between two shown neighbours", () => {
    const edges = toEdges([
      [CHARACTER.root, CHARACTER.left],
      [CHARACTER.root, CHARACTER.right],
      [CHARACTER.left, CHARACTER.right],
    ]);
    const scene = buildPersonScene({
      edges,
      expansion: EMPTY_PERSON_EXPANSION,
      nodes: toNodes([CHARACTER.root, CHARACTER.left, CHARACTER.right]),
      rootId: CHARACTER.root,
    });

    expect(scene?.edges).toEqual(edges);
  });

  it("builds no scene when the root is not in the graph", () => {
    const scene = buildPersonScene({
      edges: [],
      expansion: EMPTY_PERSON_EXPANSION,
      nodes: toNodes([CHARACTER.hub]),
      rootId: CHARACTER.root,
    });

    expect(scene).toBeNull();
  });
});

function chainScene(expansion: PersonExpansion) {
  return buildPersonScene({
    edges: toEdges([
      [CHARACTER.root, CHARACTER.hub],
      [CHARACTER.hub, CHARACTER.child],
      [CHARACTER.child, CHARACTER.grandchild],
      [CHARACTER.hub, CHARACTER.sibling],
    ]),
    expansion,
    nodes: toNodes([
      CHARACTER.root,
      CHARACTER.hub,
      CHARACTER.child,
      CHARACTER.grandchild,
      CHARACTER.sibling,
    ]),
    rootId: CHARACTER.root,
  });
}

function characterIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const suffix = String(index + 1).padStart(12, "0");
    return `b0b0b0b0-0000-4000-8000-${suffix}`;
  });
}

function collapse(
  nodeId: string,
  expansion: PersonExpansion = EMPTY_PERSON_EXPANSION,
): PersonExpansion {
  return withPersonBranch({ expansion, nodeId, state: "collapsed" });
}

function diamondScene(
  expansion: PersonExpansion,
  parents: Record<"left" | "right", Partial<CharacterGraphNodeView>> = {
    left: { importance: "major" },
    right: { importance: "central" },
  },
) {
  return buildPersonScene({
    edges: toEdges([
      [CHARACTER.root, CHARACTER.left],
      [CHARACTER.root, CHARACTER.right],
      [CHARACTER.left, CHARACTER.hub],
      [CHARACTER.right, CHARACTER.hub],
    ]),
    expansion,
    nodes: [
      ...toNodes([CHARACTER.root, CHARACTER.hub]),
      makeRelationshipGraphNode({ ...parents.left, id: CHARACTER.left }),
      makeRelationshipGraphNode({ ...parents.right, id: CHARACTER.right }),
    ],
    rootId: CHARACTER.root,
  });
}

function hubScene(childCount: number, expansion: PersonExpansion) {
  const childIds = characterIds(childCount);
  return buildPersonScene({
    edges: toEdges([
      [CHARACTER.root, CHARACTER.hub],
      ...childIds.map((id) => [CHARACTER.hub, id] as const),
    ]),
    expansion,
    nodes: toNodes([CHARACTER.root, CHARACTER.hub, ...childIds]),
    rootId: CHARACTER.root,
  });
}

function starScene(neighbourCount: number, expansion: PersonExpansion) {
  const neighbourIds = characterIds(neighbourCount);
  return buildPersonScene({
    edges: toEdges(neighbourIds.map((id) => [CHARACTER.root, id] as const)),
    expansion,
    nodes: toNodes([CHARACTER.root, ...neighbourIds]),
    rootId: CHARACTER.root,
  });
}

function toEdges(pairs: readonly (readonly [string, string])[]): CharacterGraphEdgeView[] {
  return pairs.map(([source, target], index) => {
    const suffix = String(index + 1).padStart(12, "0");
    return makeRelationshipGraphEdge({ id: `e0e0e0e0-0000-4000-8000-${suffix}`, source, target });
  });
}

function toNodes(ids: readonly string[]): CharacterGraphNodeView[] {
  return ids.map((id) => makeRelationshipGraphNode({ id }));
}
