import type { CharacterGraphEdgeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphPairStroke } from "./graph-person-strokes";

import { makeRelationshipGraphEdge, RELATIONSHIP_FIXTURE } from "../relationships.fixtures";
import { toGraphConnectionId, toGraphConnections } from "./graph-connections";
import { toGraphPairStrokes, toGraphPairStrokesById } from "./graph-person-strokes";

const CHARACTER = {
  ciri: RELATIONSHIP_FIXTURE.ciri.id,
  geralt: RELATIONSHIP_FIXTURE.geralt.id,
  yennefer: RELATIONSHIP_FIXTURE.yennefer.id,
} as const;

const PAIR = {
  geraltCiri: toGraphConnectionId(CHARACTER.geralt, CHARACTER.ciri),
  geraltYennefer: toGraphConnectionId(CHARACTER.geralt, CHARACTER.yennefer),
} as const;

const RELATIONSHIP = {
  fifth: "e5e5e5e5-0000-4000-8000-000000000005",
  first: "e1e1e1e1-0000-4000-8000-000000000001",
  fourth: "e4e4e4e4-0000-4000-8000-000000000004",
  second: "e2e2e2e2-0000-4000-8000-000000000002",
  third: "e3e3e3e3-0000-4000-8000-000000000003",
} as const;

const SEMANTICS = {
  adoptiveParent: { type: "adoptive_parent_of" },
  ancestor: { type: "ancestor_of" },
  biologicalParent: { type: "biological_parent_of" },
  enemy: { category: "conflict", directionality: "symmetric", type: "enemy_of" },
  friend: { category: "social", directionality: "symmetric", type: "friend_of" },
  guardian: { type: "guardian_of" },
  mentor: { category: "mentorship", type: "mentor_of" },
  partner: { category: "romantic", directionality: "symmetric", type: "partner_of" },
  sibling: { directionality: "symmetric", type: "sibling_of" },
  stepParent: { type: "step_parent_of" },
  ward: { type: "ward_of" },
} as const satisfies Record<string, Partial<CharacterGraphEdgeView>>;

const MASKED_EDGE_CASES: { label: string; overrides: Partial<CharacterGraphEdgeView> }[] = [
  { label: "hides its type", overrides: { typeHidden: true } },
  { label: "has no type", overrides: { type: null } },
  { label: "has no category", overrides: { category: null } },
];

describe("toGraphPairStrokes", () => {
  it("draws one family stroke pointing at ciri for a single directed edge", () => {
    const edges = [relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri)];

    expect(strokesOf(edges)).toEqual([
      [{ arrowTowardId: CHARACTER.ciri, key: RELATIONSHIP.first, tone: "family" }],
    ]);
  });

  it("draws no arrow for a single symmetric edge", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([
      [{ arrowTowardId: null, key: RELATIONSHIP.first, tone: "family" }],
    ]);
  });

  it("orders strokes by category before edge id", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([
      [
        { arrowTowardId: null, key: RELATIONSHIP.second, tone: "family" },
        { arrowTowardId: null, key: RELATIONSHIP.first, tone: "conflict" },
      ],
    ]);
  });

  it("orders strokes of one category by edge id", () => {
    const edges = [
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.adoptiveParent),
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
    ];

    expect(strokesOf(edges)).toEqual([
      [
        { arrowTowardId: CHARACTER.ciri, key: RELATIONSHIP.first, tone: "family" },
        { arrowTowardId: CHARACTER.ciri, key: RELATIONSHIP.second, tone: "family" },
      ],
    ]);
  });

  it("points each directed stroke at its own target when the edges run both ways", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.ciri, CHARACTER.geralt, SEMANTICS.ward),
    ];

    expect(strokesOf(edges)).toEqual([
      [
        { arrowTowardId: CHARACTER.ciri, key: RELATIONSHIP.first, tone: "family" },
        { arrowTowardId: CHARACTER.geralt, key: RELATIONSHIP.second, tone: "family" },
      ],
    ]);
  });

  it.each(MASKED_EDGE_CASES)(
    "draws a directed edge that $label as a masked stroke without an arrow after the visible ones",
    ({ overrides }) => {
      const edges = [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, {
          ...SEMANTICS.guardian,
          ...overrides,
        }),
        relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      ];

      expect(strokesOf(edges)).toEqual([
        [
          { arrowTowardId: null, key: RELATIONSHIP.second, tone: "conflict" },
          { arrowTowardId: null, key: RELATIONSHIP.first, tone: "masked" },
        ],
      ]);
    },
  );

  it("keeps one stroke per edge for four edges, in category order", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.friend),
      relationship(RELATIONSHIP.third, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.partner),
      relationship(RELATIONSHIP.fourth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges).map((strokes) => strokes.map((stroke) => stroke.key))).toEqual([
      [RELATIONSHIP.fourth, RELATIONSHIP.third, RELATIONSHIP.second, RELATIONSHIP.first],
    ]);
  });

  it("collapses five edges of mixed categories into one mixed pair stroke without an arrow", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.partner),
      relationship(RELATIONSHIP.third, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.friend),
      relationship(RELATIONSHIP.fourth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.fifth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.mentor),
    ];

    expect(strokesOf(edges)).toEqual([
      [{ arrowTowardId: null, key: PAIR.geraltCiri, tone: "mixed" }],
    ]);
  });

  it("collapses five family edges toward ciri into one family pair stroke pointing at ciri", () => {
    expect(strokesOf(fiveFamilyEdgesTowardCiri())).toEqual([
      [{ arrowTowardId: CHARACTER.ciri, key: PAIR.geraltCiri, tone: "family" }],
    ]);
  });

  it("collapses five edges with one masked into a masked pair stroke without an arrow", () => {
    const edges = fiveFamilyEdgesTowardCiri().map((edge) =>
      edge.id === RELATIONSHIP.third ? { ...edge, typeHidden: true } : edge,
    );

    expect(strokesOf(edges)).toEqual([
      [{ arrowTowardId: null, key: PAIR.geraltCiri, tone: "masked" }],
    ]);
  });

  it("draws one pair stroke when none of the pair's edges is in the lookup", () => {
    const edges = [relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri)];

    const strokes = toGraphConnections(edges).map((connection) =>
      toGraphPairStrokes({ connection, edgeById: new Map<string, CharacterGraphEdgeView>() }),
    );

    expect(strokes.map((pairStrokes) => pairStrokes.map((stroke) => stroke.key))).toEqual([
      [PAIR.geraltCiri],
    ]);
  });
});

describe("toGraphPairStrokesById", () => {
  it("keys the strokes of every pair by its connection id", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.yennefer, SEMANTICS.partner),
    ];

    expect(toGraphPairStrokesById({ connections: toGraphConnections(edges), edges })).toEqual(
      new Map([
        [
          PAIR.geraltCiri,
          [{ arrowTowardId: CHARACTER.ciri, key: RELATIONSHIP.first, tone: "family" }],
        ],
        [
          PAIR.geraltYennefer,
          [{ arrowTowardId: null, key: RELATIONSHIP.second, tone: "romantic" }],
        ],
      ]),
    );
  });
});

function fiveFamilyEdgesTowardCiri(): CharacterGraphEdgeView[] {
  return [
    relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
    relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.adoptiveParent),
    relationship(RELATIONSHIP.third, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.biologicalParent),
    relationship(RELATIONSHIP.fourth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.stepParent),
    relationship(RELATIONSHIP.fifth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.ancestor),
  ];
}

function relationship(
  id: string,
  source: string,
  target: string,
  overrides: Partial<CharacterGraphEdgeView> = {},
): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({ ...overrides, id, source, target });
}

function strokesOf(edges: readonly CharacterGraphEdgeView[]): GraphPairStroke[][] {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  return toGraphConnections(edges).map((connection) =>
    toGraphPairStrokes({ connection, edgeById }),
  );
}
