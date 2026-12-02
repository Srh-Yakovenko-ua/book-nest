import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { PersonPredecessors, PersonSkeletonCharacter } from "./graph-person-skeleton";

import { toGraphConnectionId } from "./graph-connections";
import { buildPersonSkeleton, EMPTY_PERSON_PREDECESSORS } from "./graph-person-skeleton";

type Hops = Record<string, Nullable<number>>;

type Link = readonly [string, string];

type SceneCase = { collapsedIds?: string[]; hops: Hops; label: string; links: Link[] };

type SkeletonConnection = { id: string; sourceId: string; targetId: string };

const ROOT = "root";

const LAYERED_HOPS: Hops = {
  anna: 1,
  boris: 1,
  clara: 2,
  dmytro: 2,
  olena: 3,
  root: 0,
};

const LAYERED_LINKS: Link[] = [
  ["root", "anna"],
  ["boris", "root"],
  ["anna", "boris"],
  ["clara", "anna"],
  ["boris", "clara"],
  ["boris", "dmytro"],
  ["clara", "dmytro"],
  ["olena", "clara"],
  ["dmytro", "olena"],
];

const SHARED_HOPS: Hops = { anna: 1, boris: 1, clara: 2, root: 0 };

const SHARED_LINKS: Link[] = [
  ["root", "boris"],
  ["root", "anna"],
  ["boris", "clara"],
  ["clara", "anna"],
];

describe("buildPersonSkeleton", () => {
  it("links every hop one character straight to the root", () => {
    const skeleton = skeletonOf({
      hops: { anna: 1, boris: 1, clara: 1, root: 0 },
      links: [
        ["root", "anna"],
        ["boris", "root"],
        ["root", "clara"],
      ],
    });

    expect(skeleton.predecessorById).toEqual(
      new Map([
        ["anna", ROOT],
        ["boris", ROOT],
        ["clara", ROOT],
      ]),
    );
  });

  it("keeps every root pair and drops the triangle among the hop one characters", () => {
    const skeleton = skeletonOf({
      hops: { anna: 1, boris: 1, clara: 1, root: 0 },
      links: [
        ["root", "anna"],
        ["root", "boris"],
        ["root", "clara"],
        ["anna", "boris"],
        ["boris", "clara"],
        ["anna", "clara"],
      ],
    });

    expect(skeleton.pairIds).toEqual(
      new Set([pairId("root", "anna"), pairId("root", "boris"), pairId("root", "clara")]),
    );
  });

  it("gives a connected scene of six characters five skeleton pairs", () => {
    const skeleton = skeletonOf({ hops: LAYERED_HOPS, links: LAYERED_LINKS });

    expect(skeleton.pairIds).toEqual(
      new Set([
        pairId("anna", "clara"),
        pairId("boris", "dmytro"),
        pairId("clara", "olena"),
        pairId("root", "anna"),
        pairId("root", "boris"),
      ]),
    );
    expect(skeleton.missingPredecessorIds).toEqual([]);
  });

  it("gives every character but the root one predecessor one hop closer to the root", () => {
    const skeleton = skeletonOf({ hops: LAYERED_HOPS, links: LAYERED_LINKS });

    expect(skeleton.predecessorById).toEqual(
      new Map([
        ["anna", "root"],
        ["boris", "root"],
        ["clara", "anna"],
        ["dmytro", "boris"],
        ["olena", "clara"],
      ]),
    );
  });

  it("reaches the root from every character in as many steps as its hop", () => {
    const skeleton = skeletonOf({ hops: LAYERED_HOPS, links: LAYERED_LINKS });

    expect(
      Object.keys(LAYERED_HOPS).map((id) => [id, stepsToRoot(skeleton.predecessorById, id)]),
    ).toEqual(Object.entries(LAYERED_HOPS));
  });

  it("closes a square across the hops at the smaller hop one character only", () => {
    const skeleton = skeletonOf({
      hops: SHARED_HOPS,
      links: [
        ["root", "anna"],
        ["root", "boris"],
        ["anna", "clara"],
        ["boris", "clara"],
      ],
    });

    expect(skeleton.pairIds).toEqual(
      new Set([pairId("anna", "clara"), pairId("root", "anna"), pairId("root", "boris")]),
    );
  });

  it("never picks a neighbour on the same or a farther hop, even with a smaller id", () => {
    const skeleton = skeletonOf({
      hops: { anna: 2, boris: 3, maria: 2, root: 0, zoya: 1 },
      links: [
        ["root", "zoya"],
        ["zoya", "anna"],
        ["zoya", "maria"],
        ["anna", "maria"],
        ["maria", "boris"],
      ],
    });

    expect(skeleton.predecessorById).toEqual(
      new Map([
        ["anna", "zoya"],
        ["boris", "maria"],
        ["maria", "zoya"],
        ["zoya", "root"],
      ]),
    );
  });

  it("links a character shared by two hop one characters to the smaller id", () => {
    const skeleton = skeletonOf({ hops: SHARED_HOPS, links: SHARED_LINKS });

    expect(skeleton.predecessorById.get("clara")).toBe("anna");
    expect(skeleton.pairIds.has(pairId("boris", "clara"))).toBe(false);
  });

  it("breaks a tie between two pairs to the same predecessor by the smaller pair id", () => {
    const skeleton = buildPersonSkeleton({
      characters: charactersOf({ anna: 1, root: 0 }),
      connections: [
        { id: "pair-root-anna-second", sourceId: "root", targetId: "anna" },
        { id: "pair-root-anna-first", sourceId: "anna", targetId: "root" },
      ],
      previous: EMPTY_PERSON_PREDECESSORS,
      rootId: ROOT,
    });

    expect(skeleton.pairIds).toEqual(new Set(["pair-root-anna-first"]));
  });

  it("builds the same skeleton whatever order the characters and pairs come in", () => {
    const reversedHops = Object.fromEntries(Object.entries(LAYERED_HOPS).reverse());
    const reversedLinks = [...LAYERED_LINKS].reverse();

    expect(skeletonOf({ hops: reversedHops, links: reversedLinks })).toEqual(
      skeletonOf({ hops: LAYERED_HOPS, links: LAYERED_LINKS }),
    );
  });

  it("keeps a remembered predecessor that is still valid over a smaller id", () => {
    const skeleton = skeletonOf({
      hops: SHARED_HOPS,
      links: SHARED_LINKS,
      previous: new Map([["clara", "boris"]]),
    });

    expect(skeleton.predecessorById.get("clara")).toBe("boris");
    expect(skeleton.pairIds).toEqual(
      new Set([pairId("boris", "clara"), pairId("root", "anna"), pairId("root", "boris")]),
    );
  });

  it.each<SceneCase>([
    {
      collapsedIds: ["boris"],
      hops: SHARED_HOPS,
      label: "its branch is collapsed",
      links: SHARED_LINKS,
    },
    { hops: { anna: 1, clara: 2, root: 0 }, label: "it left the scene", links: SHARED_LINKS },
    {
      hops: SHARED_HOPS,
      label: "its pair is gone",
      links: SHARED_LINKS.filter(([sourceId]) => sourceId !== "boris"),
    },
    {
      hops: { ...SHARED_HOPS, boris: 2 },
      label: "it moved to the same hop",
      links: [...SHARED_LINKS, ["anna", "boris"]],
    },
  ])(
    "falls back to the smaller id when the remembered predecessor $label",
    ({ collapsedIds, hops, links }) => {
      const skeleton = skeletonOf({
        collapsedIds,
        hops,
        links,
        previous: new Map([["clara", "boris"]]),
      });

      expect(skeleton.predecessorById.get("clara")).toBe("anna");
    },
  );

  it.each<SceneCase>([
    {
      hops: { anna: 1, olena: 1, root: 0 },
      label: "only links a character on its own hop",
      links: [
        ["root", "anna"],
        ["anna", "olena"],
      ],
    },
    {
      collapsedIds: ["boris"],
      hops: { anna: 1, boris: 1, olena: 2, root: 0 },
      label: "only links a collapsed branch",
      links: [
        ["root", "anna"],
        ["root", "boris"],
        ["boris", "olena"],
      ],
    },
    {
      hops: { anna: 1, olena: 2, root: 0 },
      label: "has no link at all",
      links: [["root", "anna"]],
    },
    {
      hops: { anna: 1, olena: null, root: 0 },
      label: "has no hop",
      links: [
        ["root", "anna"],
        ["anna", "olena"],
      ],
    },
  ])(
    "lists a character that $label as missing a predecessor without inventing a pair",
    ({ collapsedIds, hops, links }) => {
      const skeleton = skeletonOf({ collapsedIds, hops, links });

      expect(skeleton.missingPredecessorIds).toEqual(["olena"]);
      expect(skeleton.predecessorById.has("olena")).toBe(false);
      expect([...skeleton.pairIds].filter((id) => id.includes("olena"))).toEqual([]);
    },
  );
});

function charactersOf(
  hops: Hops,
  collapsedIds: readonly string[] = [],
): ReadonlyMap<string, PersonSkeletonCharacter> {
  return new Map(
    Object.entries(hops).map(([id, hop]): [string, PersonSkeletonCharacter] => [
      id,
      { canExpand: collapsedIds.includes(id), hop },
    ]),
  );
}

function pairId(leftId: string, rightId: string): string {
  return toGraphConnectionId(leftId, rightId);
}

function pairsOf(links: readonly Link[]): SkeletonConnection[] {
  return links.map(([sourceId, targetId]) => ({
    id: pairId(sourceId, targetId),
    sourceId,
    targetId,
  }));
}

function skeletonOf({
  collapsedIds = [],
  hops,
  links,
  previous = EMPTY_PERSON_PREDECESSORS,
}: {
  collapsedIds?: readonly string[];
  hops: Hops;
  links: readonly Link[];
  previous?: PersonPredecessors;
}) {
  return buildPersonSkeleton({
    characters: charactersOf(hops, collapsedIds),
    connections: pairsOf(links),
    previous,
    rootId: ROOT,
  });
}

function stepsToRoot(predecessorById: PersonPredecessors, id: string): Nullable<number> {
  const seen = new Set<string>();
  let current = id;
  while (current !== ROOT) {
    const predecessorId = predecessorById.get(current);
    if (predecessorId === undefined || seen.has(current)) return null;
    seen.add(current);
    current = predecessorId;
  }
  return seen.size;
}
