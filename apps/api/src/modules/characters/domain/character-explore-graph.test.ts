import type {
  RelationshipCategory,
  RelationshipDirectionality,
  RelationshipType,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphEdgeSource } from "./character-graph.js";
import type { RelationshipBookStateSource } from "./character-relationship.mapper.js";
import type {
  ReaderBookPosition,
  RelationshipReaderContext,
} from "./relationship-reader-projection.js";

import { computeExploreGraphFlags } from "./character-explore-graph.js";

type FamilyCase = {
  directionality: RelationshipDirectionality;
  label: string;
  source: string;
  target: string;
  type: RelationshipType;
};

type RelationSeed = {
  category?: RelationshipCategory;
  directionality?: RelationshipDirectionality;
  source?: string;
  state?: Partial<RelationshipBookStateSource>;
  target?: string;
  type?: RelationshipType;
};

const BOOK = {
  other: "20000000-0000-4000-8000-000000000002",
  own: "20000000-0000-4000-8000-000000000001",
} as const;

const CHARACTER = {
  cousin: "33333333-3333-4333-8333-333333333333",
  kin: "22222222-2222-4222-8222-222222222222",
  root: "11111111-1111-4111-8111-111111111111",
} as const;

const FLAGS = {
  both: { canExploreFamilyTree: true, canExplorePerson: true },
  none: { canExploreFamilyTree: false, canExplorePerson: false },
  personOnly: { canExploreFamilyTree: false, canExplorePerson: true },
} as const;

const RELATIONSHIP_ID = "0000000a-0000-4000-8000-000000000001";

const FAMILY_CASES: FamilyCase[] = [
  {
    directionality: "directed",
    label: "a child",
    source: CHARACTER.root,
    target: CHARACTER.kin,
    type: "biological_parent_of",
  },
  {
    directionality: "directed",
    label: "a parent",
    source: CHARACTER.kin,
    target: CHARACTER.root,
    type: "biological_parent_of",
  },
  {
    directionality: "symmetric",
    label: "a sibling",
    source: CHARACTER.root,
    target: CHARACTER.kin,
    type: "sibling_of",
  },
  {
    directionality: "symmetric",
    label: "a spouse",
    source: CHARACTER.kin,
    target: CHARACTER.root,
    type: "spouse_of",
  },
];

function flagsOf(edges: GraphEdgeSource[], position: ReaderBookPosition = { kind: "unknown" }) {
  return computeExploreGraphFlags({
    characterId: CHARACTER.root,
    edges,
    readerContext: readerContext(position),
  });
}

function readerContext(position: ReaderBookPosition): RelationshipReaderContext {
  return {
    books: new Map([
      [BOOK.own, { id: BOOK.own, partNumber: null, position, seriesId: null, title: "Book" }],
    ]),
    scope: { bookId: BOOK.own, kind: "direct" },
  };
}

function readerOnPage(page: number): ReaderBookPosition {
  return { kind: "position", reader: { page } };
}

function relation({
  category = "family",
  directionality = "symmetric",
  source = CHARACTER.root,
  state = {},
  target = CHARACTER.kin,
  type = "sibling_of",
}: RelationSeed = {}): GraphEdgeSource {
  return {
    bookStates: [stateSource(state)],
    category,
    createdAt: new Date("2024-01-01T00:00:00.000Z"),
    customType: null,
    directionality,
    id: RELATIONSHIP_ID,
    isCanonical: true,
    sourceCharacterId: source,
    sourceLabel: null,
    targetCharacterId: target,
    targetLabel: null,
    type,
    updatedAt: new Date("2024-01-02T00:00:00.000Z"),
  };
}

function stateSource(overrides: Partial<RelationshipBookStateSource>): RelationshipBookStateSource {
  return {
    bookId: BOOK.own,
    createdAt: new Date("2024-01-01T00:00:00.000Z"),
    description: null,
    endedAudioSeconds: null,
    endedChapter: null,
    endedPage: null,
    hideRelationshipAsSpoiler: false,
    id: "0000000b-0000-4000-8000-000000000001",
    introducedAudioSeconds: null,
    introducedChapter: null,
    introducedPage: null,
    isDescriptionSpoiler: false,
    isTypeSpoiler: false,
    relationshipId: RELATIONSHIP_ID,
    status: "active",
    updatedAt: new Date("2024-01-02T00:00:00.000Z"),
    ...overrides,
  };
}

describe("computeExploreGraphFlags", () => {
  it("opens neither graph without relationships", () => {
    expect(flagsOf([])).toEqual(FLAGS.none);
  });

  it.each(FAMILY_CASES)(
    "opens both graphs for a character with only $label",
    ({ directionality, source, target, type }) => {
      expect(flagsOf([relation({ directionality, source, target, type })])).toEqual(FLAGS.both);
    },
  );

  it("opens only the person graph for a social relationship", () => {
    expect(flagsOf([relation({ category: "social", type: "friend_of" })])).toEqual(
      FLAGS.personOnly,
    );
  });

  it("opens only the person graph for a family relationship with a masked type", () => {
    expect(flagsOf([relation({ state: { isTypeSpoiler: true } })])).toEqual(FLAGS.personOnly);
  });

  it("opens neither graph for a relationship hidden entirely as a spoiler", () => {
    expect(flagsOf([relation({ state: { hideRelationshipAsSpoiler: true } })])).toEqual(FLAGS.none);
  });

  it("opens neither graph for a relationship introduced beyond the reader's page", () => {
    const edges = [relation({ state: { introducedPage: 200 } })];

    expect(flagsOf(edges, readerOnPage(50))).toEqual(FLAGS.none);
  });

  it("opens both graphs once the reader's page is past the introduction", () => {
    const edges = [relation({ state: { introducedPage: 200 } })];

    expect(flagsOf(edges, readerOnPage(250))).toEqual(FLAGS.both);
  });

  it("opens neither graph for a relationship with a state only in another book", () => {
    expect(flagsOf([relation({ state: { bookId: BOOK.other } })])).toEqual(FLAGS.none);
  });

  it("opens neither graph for a family relationship between two other characters", () => {
    const edges = [relation({ source: CHARACTER.kin, target: CHARACTER.cousin })];

    expect(flagsOf(edges)).toEqual(FLAGS.none);
  });
});
