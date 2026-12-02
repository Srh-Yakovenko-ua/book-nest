import { describe, expect, it } from "vitest";

import { makeRelationshipGraphEdge, RELATIONSHIP_FIXTURE } from "../relationships.fixtures";
import { toGraphConnectionId, toGraphConnections } from "./graph-connections";
import { toGraphPersonLineConnections } from "./graph-person-line-visibility";

const CHARACTER = {
  ciri: RELATIONSHIP_FIXTURE.ciri.id,
  geralt: RELATIONSHIP_FIXTURE.geralt.id,
  yennefer: RELATIONSHIP_FIXTURE.yennefer.id,
} as const;

const PAIR = {
  ciriYennefer: toGraphConnectionId(CHARACTER.ciri, CHARACTER.yennefer),
  geraltCiri: toGraphConnectionId(CHARACTER.geralt, CHARACTER.ciri),
  geraltYennefer: toGraphConnectionId(CHARACTER.geralt, CHARACTER.yennefer),
} as const;

const EDGES = [
  makeRelationshipGraphEdge({ id: "e1", source: CHARACTER.geralt, target: CHARACTER.ciri }),
  makeRelationshipGraphEdge({ id: "e2", source: CHARACTER.geralt, target: CHARACTER.yennefer }),
  makeRelationshipGraphEdge({ id: "e3", source: CHARACTER.yennefer, target: CHARACTER.ciri }),
];

const SKELETON_PAIR_IDS: ReadonlySet<string> = new Set([PAIR.geraltCiri, PAIR.geraltYennefer]);

describe("toGraphPersonLineConnections", () => {
  it("draws every pair for all lines", () => {
    const connections = toGraphConnections(EDGES);

    const drawn = toGraphPersonLineConnections({
      connections,
      lines: "all",
      skeletonPairIds: SKELETON_PAIR_IDS,
    });

    expect(drawn).toEqual(connections);
    expect(drawn.map(({ id }) => id)).toEqual([
      PAIR.geraltCiri,
      PAIR.geraltYennefer,
      PAIR.ciriYennefer,
    ]);
  });

  it("draws only the skeleton pairs for the main lines", () => {
    const drawn = toGraphPersonLineConnections({
      connections: toGraphConnections(EDGES),
      lines: "primary",
      skeletonPairIds: SKELETON_PAIR_IDS,
    });

    expect(drawn.map(({ id }) => id)).toEqual([PAIR.geraltCiri, PAIR.geraltYennefer]);
  });

  it("draws no pair for the main lines while the skeleton is empty", () => {
    const drawn = toGraphPersonLineConnections({
      connections: toGraphConnections(EDGES),
      lines: "primary",
      skeletonPairIds: new Set(),
    });

    expect(drawn).toEqual([]);
  });

  it("ignores skeleton pairs the scene does not draw", () => {
    const drawn = toGraphPersonLineConnections({
      connections: toGraphConnections(EDGES.slice(0, 1)),
      lines: "primary",
      skeletonPairIds: SKELETON_PAIR_IDS,
    });

    expect(drawn.map(({ id }) => id)).toEqual([PAIR.geraltCiri]);
  });

  it.each(["all", "primary"] as const)("leaves the given pairs untouched for %s lines", (lines) => {
    const connections = Object.freeze(toGraphConnections(EDGES));

    toGraphPersonLineConnections({ connections, lines, skeletonPairIds: SKELETON_PAIR_IDS });

    expect(connections).toEqual(toGraphConnections(EDGES));
  });
});
