import type { CharacterGraphEdgeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphPairTone } from "./graph-person-semantics";
import type { GraphPairStroke } from "./graph-person-strokes";

import { makeRelationshipGraphEdge, RELATIONSHIP_FIXTURE } from "../relationships.fixtures";
import { toGraphConnectionId, toGraphConnections } from "./graph-connections";
import { toGraphPairSemanticsById } from "./graph-person-semantics";
import { toGraphPairStroke, toGraphPairStrokesById } from "./graph-person-strokes";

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

describe("toGraphPairStroke", () => {
  it("draws one family line pointing at ciri for a single directed edge", () => {
    const edges = [relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri)];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: CHARACTER.ciri, tone: "family" }]);
  });

  it("points the line at geralt for a single directed edge from ciri to geralt", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.ciri, CHARACTER.geralt, SEMANTICS.ward),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: CHARACTER.geralt, tone: "family" }]);
  });

  it("draws no arrow for a single symmetric edge", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "family" }]);
  });

  it("draws one mixed line without an arrow for two symmetric edges of two categories", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "mixed" }]);
  });

  it("draws one family line pointing at ciri for two family edges toward ciri", () => {
    const edges = [
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.adoptiveParent),
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: CHARACTER.ciri, tone: "family" }]);
  });

  it("points a mixed line at ciri when edges of two categories all point at ciri", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.mentor),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: CHARACTER.ciri, tone: "mixed" }]);
  });

  it("draws one family line without an arrow when the family edges run both ways", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.ciri, CHARACTER.geralt, SEMANTICS.ward),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "family" }]);
  });

  it("draws one family line without an arrow for a symmetric and a directed family edge", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "family" }]);
  });

  it.each(MASKED_EDGE_CASES)(
    "draws a single directed edge that $label as a masked line without an arrow",
    ({ overrides }) => {
      const edges = [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, {
          ...SEMANTICS.guardian,
          ...overrides,
        }),
      ];

      expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "masked" }]);
    },
  );

  it.each(MASKED_EDGE_CASES)(
    "draws the whole pair as a masked line when one of its edges $label",
    ({ overrides }) => {
      const edges = [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, {
          ...SEMANTICS.guardian,
          ...overrides,
        }),
        relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      ];

      expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "masked" }]);
    },
  );

  it("draws one mixed line without an arrow for four symmetric edges of four categories", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.friend),
      relationship(RELATIONSHIP.third, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.partner),
      relationship(RELATIONSHIP.fourth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.sibling),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "mixed" }]);
  });

  it("collapses five edges of mixed categories into one mixed pair stroke without an arrow", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.partner),
      relationship(RELATIONSHIP.third, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.friend),
      relationship(RELATIONSHIP.fourth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.enemy),
      relationship(RELATIONSHIP.fifth, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.mentor),
    ];

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "mixed" }]);
  });

  it("collapses five family edges toward ciri into one family pair stroke pointing at ciri", () => {
    expect(strokesOf(fiveFamilyEdgesTowardCiri())).toEqual([
      { arrowTowardId: CHARACTER.ciri, tone: "family" },
    ]);
  });

  it("collapses five edges with one masked into a masked pair stroke without an arrow", () => {
    const edges = fiveFamilyEdgesTowardCiri().map((edge) =>
      edge.id === RELATIONSHIP.third ? { ...edge, typeHidden: true } : edge,
    );

    expect(strokesOf(edges)).toEqual([{ arrowTowardId: null, tone: "masked" }]);
  });

  it("draws one masked line without an arrow when none of the pair's edges is in the lookup", () => {
    const edges = [relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri)];

    const strokes = toGraphConnections(edges).map((connection) =>
      toGraphPairStroke({ connection, edgeById: new Map<string, CharacterGraphEdgeView>() }),
    );

    expect(strokes).toEqual([{ arrowTowardId: null, tone: "masked" }]);
  });
});

describe("toGraphPairStrokesById", () => {
  it("keys the single line of every pair by its connection id", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.yennefer, SEMANTICS.partner),
    ];

    expect(toGraphPairStrokesById({ connections: toGraphConnections(edges), edges })).toEqual(
      new Map<string, GraphPairStroke>([
        [PAIR.geraltCiri, { arrowTowardId: CHARACTER.ciri, tone: "family" }],
        [PAIR.geraltYennefer, { arrowTowardId: null, tone: "romantic" }],
      ]),
    );
  });

  it("draws a line only for the pairs it is given", () => {
    const edges = [
      relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri),
      relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.yennefer, SEMANTICS.partner),
    ];
    const connections = toGraphConnections(edges).filter(
      (connection) => connection.id === PAIR.geraltYennefer,
    );

    expect([...toGraphPairStrokesById({ connections, edges }).keys()]).toEqual([
      PAIR.geraltYennefer,
    ]);
  });
});

describe("pair tone on the canvas and in the panel", () => {
  it.each<{ edges: CharacterGraphEdgeView[]; label: string; tone: GraphPairTone }>([
    {
      edges: [relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri)],
      label: "a single family edge",
      tone: "family",
    },
    {
      edges: [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
        relationship(RELATIONSHIP.second, CHARACTER.ciri, CHARACTER.geralt, SEMANTICS.ward),
      ],
      label: "family edges running both ways",
      tone: "family",
    },
    {
      edges: [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.guardian),
        relationship(RELATIONSHIP.second, CHARACTER.geralt, CHARACTER.ciri, SEMANTICS.mentor),
      ],
      label: "edges of two categories",
      tone: "mixed",
    },
    {
      edges: [
        relationship(RELATIONSHIP.first, CHARACTER.geralt, CHARACTER.ciri, { typeHidden: true }),
      ],
      label: "a masked edge",
      tone: "masked",
    },
  ])("tones the line and the panel pair $tone alike for $label", ({ edges, tone }) => {
    const connections = toGraphConnections(edges);
    const panelPairs = [...toGraphPairSemanticsById({ connections, edges }).values()];
    const strokes = [...toGraphPairStrokesById({ connections, edges }).values()];

    expect({
      panel: panelPairs.map((semantics) => semantics.tone),
      stroke: strokes.map((stroke) => stroke.tone),
    }).toEqual({ panel: [tone], stroke: [tone] });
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

function strokesOf(edges: readonly CharacterGraphEdgeView[]): GraphPairStroke[] {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  return toGraphConnections(edges).map((connection) => toGraphPairStroke({ connection, edgeById }));
}
