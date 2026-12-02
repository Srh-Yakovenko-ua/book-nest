import { describe, expect, it } from "vitest";

import type { GraphPersonRouteLink } from "./graph-person-center-route";
import type { PersonPredecessors, PersonSkeletonCharacter } from "./graph-person-skeleton";

import { toGraphPersonCenterRoute } from "./graph-person-center-route";
import { buildPersonSkeleton, EMPTY_PERSON_PREDECESSORS } from "./graph-person-skeleton";

type RouteConnection = { id: string; sourceId: string; targetId: string };

const ROOT = "root";

const CONNECTIONS: RouteConnection[] = [
  { id: "pair-root-anna", sourceId: ROOT, targetId: "anna" },
  { id: "pair-boris-root", sourceId: "boris", targetId: ROOT },
  { id: "pair-clara-anna", sourceId: "clara", targetId: "anna" },
  { id: "pair-boris-clara", sourceId: "boris", targetId: "clara" },
  { id: "pair-dmytro-clara", sourceId: "dmytro", targetId: "clara" },
];

const PREDECESSORS: PersonPredecessors = new Map([
  ["anna", ROOT],
  ["boris", ROOT],
  ["clara", "anna"],
  ["dmytro", "clara"],
]);

const LAYERED_HOPS: Record<string, number> = {
  anna: 1,
  boris: 1,
  clara: 2,
  dmytro: 2,
  olena: 3,
  root: 0,
};

const LAYERED_CONNECTIONS: RouteConnection[] = [
  { id: "layered-root-anna", sourceId: ROOT, targetId: "anna" },
  { id: "layered-boris-root", sourceId: "boris", targetId: ROOT },
  { id: "layered-anna-boris", sourceId: "anna", targetId: "boris" },
  { id: "layered-clara-anna", sourceId: "clara", targetId: "anna" },
  { id: "layered-boris-clara", sourceId: "boris", targetId: "clara" },
  { id: "layered-boris-dmytro", sourceId: "boris", targetId: "dmytro" },
  { id: "layered-clara-dmytro", sourceId: "clara", targetId: "dmytro" },
  { id: "layered-olena-clara", sourceId: "olena", targetId: "clara" },
  { id: "layered-dmytro-olena", sourceId: "dmytro", targetId: "olena" },
];

describe("toGraphPersonCenterRoute", () => {
  it.each<{ characterId: string; hop: number; route: GraphPersonRouteLink[] }>([
    {
      characterId: "anna",
      hop: 1,
      route: [{ connectionId: "pair-root-anna", fromId: "anna", toId: ROOT }],
    },
    {
      characterId: "clara",
      hop: 2,
      route: [
        { connectionId: "pair-clara-anna", fromId: "clara", toId: "anna" },
        { connectionId: "pair-root-anna", fromId: "anna", toId: ROOT },
      ],
    },
    {
      characterId: "dmytro",
      hop: 3,
      route: [
        { connectionId: "pair-dmytro-clara", fromId: "dmytro", toId: "clara" },
        { connectionId: "pair-clara-anna", fromId: "clara", toId: "anna" },
        { connectionId: "pair-root-anna", fromId: "anna", toId: ROOT },
      ],
    },
  ])(
    "walks $characterId to the root in $hop steps along its predecessors",
    ({ characterId, route }) => {
      expect(routeOf({ characterId })).toEqual(route);
    },
  );

  it("follows the given predecessor when two neighbours lead to the root", () => {
    const predecessorById = new Map<string, string>([...PREDECESSORS, ["clara", "boris"]]);

    expect(routeOf({ characterId: "clara", predecessorById })).toEqual([
      { connectionId: "pair-boris-clara", fromId: "clara", toId: "boris" },
      { connectionId: "pair-boris-root", fromId: "boris", toId: ROOT },
    ]);
  });

  it.each<{ connection: RouteConnection; label: string }>([
    {
      connection: { id: "pair-anna-root", sourceId: "anna", targetId: ROOT },
      label: "from the character to the root",
    },
    {
      connection: { id: "pair-anna-root", sourceId: ROOT, targetId: "anna" },
      label: "from the root to the character",
    },
  ])("takes the same pair when it is stored $label", ({ connection }) => {
    expect(routeOf({ characterId: "anna", connections: [connection] })).toEqual([
      { connectionId: "pair-anna-root", fromId: "anna", toId: ROOT },
    ]);
  });

  it.each<{ characterId: string; label: string; predecessorById: PersonPredecessors }>([
    { characterId: ROOT, label: "the root itself", predecessorById: PREDECESSORS },
    {
      characterId: "dmytro",
      label: "a character without a predecessor",
      predecessorById: EMPTY_PERSON_PREDECESSORS,
    },
    {
      characterId: "dmytro",
      label: "a chain that loses its predecessor halfway",
      predecessorById: new Map([
        ["clara", "anna"],
        ["dmytro", "clara"],
      ]),
    },
    {
      characterId: "dmytro",
      label: "a chain that cycles before the root",
      predecessorById: new Map([
        ["anna", "clara"],
        ["clara", "anna"],
        ["dmytro", "clara"],
      ]),
    },
    {
      characterId: "dmytro",
      label: "a chain whose predecessor has no pair with it",
      predecessorById: new Map([
        ["anna", "boris"],
        ["boris", ROOT],
        ["clara", "anna"],
        ["dmytro", "clara"],
      ]),
    },
  ])("finds no route for $label", ({ characterId, predecessorById }) => {
    expect(routeOf({ characterId, predecessorById })).toEqual([]);
  });

  it("steps from every character only along the pairs of the skeleton", () => {
    const { routeById, skeleton } = layeredSkeletonRoutes();

    const routedPairIds = [...routeById.values()].flatMap((route) =>
      route.map((link) => link.connectionId),
    );

    expect(new Set(routedPairIds)).toEqual(skeleton.pairIds);
  });

  it("walks every character of the skeleton to the root in as many steps as its hop", () => {
    const { routeById } = layeredSkeletonRoutes();

    const stepsById = Object.fromEntries(
      [...routeById].map(([characterId, route]): [string, number] => [characterId, route.length]),
    );

    expect(stepsById).toEqual(LAYERED_HOPS);
  });
});

function layeredSkeletonRoutes() {
  const skeleton = buildPersonSkeleton({
    characters: new Map(
      Object.entries(LAYERED_HOPS).map(([id, hop]): [string, PersonSkeletonCharacter] => [
        id,
        { canExpand: false, hop },
      ]),
    ),
    connections: LAYERED_CONNECTIONS,
    previous: EMPTY_PERSON_PREDECESSORS,
    rootId: ROOT,
  });
  const routeById = new Map(
    Object.keys(LAYERED_HOPS).map((characterId): [string, readonly GraphPersonRouteLink[]] => [
      characterId,
      routeOf({
        characterId,
        connections: LAYERED_CONNECTIONS,
        predecessorById: skeleton.predecessorById,
      }),
    ]),
  );
  return { routeById, skeleton };
}

function routeOf({
  characterId,
  connections = CONNECTIONS,
  predecessorById = PREDECESSORS,
}: {
  characterId: string;
  connections?: readonly RouteConnection[];
  predecessorById?: PersonPredecessors;
}): readonly GraphPersonRouteLink[] {
  return toGraphPersonCenterRoute({ characterId, connections, predecessorById, rootId: ROOT });
}
