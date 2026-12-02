import type { CharacterGraphEdgeView, CharacterGraphNodeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { PersonExpansion } from "./graph-person-scene";

import { makeRelationshipGraphEdge, makeRelationshipGraphNode } from "../relationships.fixtures";
import {
  buildPersonLayoutScene,
  buildPersonScene,
  EMPTY_PERSON_EXPANSION,
  withPersonBranch,
} from "./graph-person-scene";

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

  it("keeps a character shown while another neighbour on the ring before it is open", () => {
    const scene = diamondScene(collapse(CHARACTER.right));

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.hub, CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("hides a character once every neighbour on the ring before it is collapsed", () => {
    const scene = diamondScene(collapse(CHARACTER.left, collapse(CHARACTER.right)));

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("lists a character reached from two neighbours only once", () => {
    expect(
      diamondScene(EMPTY_PERSON_EXPANSION)
        ?.nodes.map((node) => node.id)
        .sort(),
    ).toEqual([CHARACTER.hub, CHARACTER.left, CHARACTER.right, CHARACTER.root].sort());
  });

  it("hides a character whose only open link runs along its own ring", () => {
    const scene = buildPersonScene({
      edges: toEdges([
        [CHARACTER.root, CHARACTER.left],
        [CHARACTER.root, CHARACTER.right],
        [CHARACTER.left, CHARACTER.hub],
        [CHARACTER.right, CHARACTER.child],
        [CHARACTER.hub, CHARACTER.child],
      ]),
      expansion: collapse(CHARACTER.left),
      nodes: toNodes([
        CHARACTER.root,
        CHARACTER.left,
        CHARACTER.right,
        CHARACTER.hub,
        CHARACTER.child,
      ]),
      rootId: CHARACTER.root,
    });

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.child, CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("never collapses the root", () => {
    expect(hubScene(2, collapse(CHARACTER.root))?.nodes).toHaveLength(4);
  });

  it("offers no branch on the root even when asked to collapse it", () => {
    expect(hubScene(2, collapse(CHARACTER.root))?.branchById.has(CHARACTER.root)).toBe(false);
  });

  it("keeps every character shown when a neighbour that owns none is collapsed", () => {
    const scene = diamondScene(collapse(CHARACTER.left));

    expect(new Set(scene?.nodes.map((node) => node.id))).toEqual(
      new Set([CHARACTER.hub, CHARACTER.left, CHARACTER.right, CHARACTER.root]),
    );
  });

  it("keeps offering to expand a collapsed neighbour whose characters stay shown, with nothing to add", () => {
    expect(diamondScene(collapse(CHARACTER.left))?.branchById.get(CHARACTER.left)).toEqual({
      size: 0,
      state: "collapsed",
    });
  });

  it.each([
    { id: CHARACTER.left, side: "left" },
    { id: CHARACTER.right, side: "right" },
  ])(
    "offers no collapse on the $side neighbour while its character stays reachable through the other",
    ({ id }) => {
      expect(diamondScene(EMPTY_PERSON_EXPANSION)?.branchById.has(id)).toBe(false);
    },
  );

  it("offers to collapse the last open neighbour leading to a shared character", () => {
    expect(diamondScene(collapse(CHARACTER.right))?.branchById.get(CHARACTER.left)).toEqual({
      size: 1,
      state: "expanded",
    });
  });

  it("counts a character behind two collapsed neighbours in the expand of each, not twice in total", () => {
    const scene = diamondScene(collapse(CHARACTER.left, collapse(CHARACTER.right)));

    expect({
      left: scene?.branchById.get(CHARACTER.left),
      right: scene?.branchById.get(CHARACTER.right),
    }).toEqual({
      left: { size: 1, state: "collapsed" },
      right: { size: 1, state: "collapsed" },
    });
  });

  it("leaves the characters behind a collapsed sub-branch out of what an expand adds", () => {
    expect(
      chainScene(collapse(CHARACTER.hub, collapse(CHARACTER.child)))?.branchById.get(CHARACTER.hub),
    ).toEqual({ size: 2, state: "collapsed" });
  });

  it("offers no branch on a character hidden behind a collapsed branch", () => {
    expect(
      chainScene(collapse(CHARACTER.hub, collapse(CHARACTER.child)))?.branchById.has(
        CHARACTER.child,
      ),
    ).toBe(false);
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

describe("buildPersonLayoutScene", () => {
  it.each([
    { fixture: "chain", input: chainInput() },
    { fixture: "diamond", input: diamondInput() },
  ])("lays out the $fixture like a scene with every branch open", ({ input }) => {
    const scene = buildPersonScene({ ...input, expansion: EMPTY_PERSON_EXPANSION });

    expect(buildPersonLayoutScene(input)).toEqual({
      edges: scene?.edges,
      hopById: scene?.hopById,
      nodes: scene?.nodes,
      rootId: scene?.rootId,
    });
  });

  it("rings the far corner of the diamond two steps from the root", () => {
    expect(buildPersonLayoutScene(diamondInput())?.hopById).toEqual(
      new Map([
        [CHARACTER.hub, 2],
        [CHARACTER.left, 1],
        [CHARACTER.right, 1],
        [CHARACTER.root, 0],
      ]),
    );
  });

  it("lays out nothing when the root is not in the graph", () => {
    const layout = buildPersonLayoutScene({
      edges: [],
      nodes: toNodes([CHARACTER.hub]),
      rootId: CHARACTER.root,
    });

    expect(layout).toBeNull();
  });
});

function chainInput() {
  return {
    edges: toEdges([
      [CHARACTER.root, CHARACTER.hub],
      [CHARACTER.hub, CHARACTER.child],
      [CHARACTER.child, CHARACTER.grandchild],
      [CHARACTER.hub, CHARACTER.sibling],
    ]),
    nodes: toNodes([
      CHARACTER.root,
      CHARACTER.hub,
      CHARACTER.child,
      CHARACTER.grandchild,
      CHARACTER.sibling,
    ]),
    rootId: CHARACTER.root,
  };
}

function chainScene(expansion: PersonExpansion) {
  return buildPersonScene({ ...chainInput(), expansion });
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

function diamondInput() {
  return {
    edges: toEdges([
      [CHARACTER.root, CHARACTER.left],
      [CHARACTER.root, CHARACTER.right],
      [CHARACTER.left, CHARACTER.hub],
      [CHARACTER.right, CHARACTER.hub],
    ]),
    nodes: [
      ...toNodes([CHARACTER.root, CHARACTER.hub]),
      makeRelationshipGraphNode({ id: CHARACTER.left, importance: "major" }),
      makeRelationshipGraphNode({ id: CHARACTER.right, importance: "central" }),
    ],
    rootId: CHARACTER.root,
  };
}

function diamondScene(expansion: PersonExpansion) {
  return buildPersonScene({ ...diamondInput(), expansion });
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
