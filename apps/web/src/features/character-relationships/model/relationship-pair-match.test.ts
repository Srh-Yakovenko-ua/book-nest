import type { RelationshipIdentity } from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  findRelationshipPairMatches,
  isRelationshipPairMatch,
  toRelationshipDuplicateCandidate,
} from "./relationship-pair-match";
import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";

const { ciri: CIRI, geralt: GERALT } = RELATIONSHIP_FIXTURE;

const SIDES = {
  ciriFirst: {
    source: makeRelationshipParticipant(CIRI),
    target: makeRelationshipParticipant(GERALT),
  },
  geraltFirst: {
    source: makeRelationshipParticipant(GERALT),
    target: makeRelationshipParticipant(CIRI),
  },
} as const;

const IDENTITIES = {
  brothersInArms: {
    directionality: "directed",
    normalizedCustomType: "брати по зброї",
    sourceCharacterId: GERALT.id,
    targetCharacterId: CIRI.id,
    type: "custom",
  },
  distrust: {
    directionality: "directed",
    normalizedCustomType: null,
    sourceCharacterId: GERALT.id,
    targetCharacterId: CIRI.id,
    type: "distrusts",
  },
  friendship: {
    directionality: "symmetric",
    normalizedCustomType: null,
    sourceCharacterId: GERALT.id,
    targetCharacterId: CIRI.id,
    type: "friend_of",
  },
  guardianship: {
    directionality: "directed",
    normalizedCustomType: null,
    sourceCharacterId: GERALT.id,
    targetCharacterId: CIRI.id,
    type: "guardian_of",
  },
} as const satisfies Record<string, RelationshipIdentity>;

function customEdge(customType: string) {
  return makeRelationshipEdge({
    category: "custom",
    customType,
    type: "custom",
    ...SIDES.geraltFirst,
  });
}

describe("isRelationshipPairMatch", () => {
  it("matches the inverse type stored with the sides swapped", () => {
    const wardship = makeRelationshipEdge({ type: "ward_of", ...SIDES.ciriFirst });

    expect(isRelationshipPairMatch({ edge: wardship, identity: IDENTITIES.guardianship })).toBe(
      true,
    );
  });

  it("does not match the inverse type stored with the same sides", () => {
    const wardship = makeRelationshipEdge({ type: "ward_of", ...SIDES.geraltFirst });

    expect(isRelationshipPairMatch({ edge: wardship, identity: IDENTITIES.guardianship })).toBe(
      false,
    );
  });

  it("matches a symmetric type stored in the reversed order", () => {
    const friendship = makeRelationshipEdge({
      category: "social",
      directionality: "symmetric",
      type: "friend_of",
      ...SIDES.ciriFirst,
    });

    expect(isRelationshipPairMatch({ edge: friendship, identity: IDENTITIES.friendship })).toBe(
      true,
    );
  });

  it("matches a one-way type without an inverse only in the same direction", () => {
    const sameDirection = makeRelationshipEdge({
      category: "social",
      type: "distrusts",
      ...SIDES.geraltFirst,
    });
    const reversed = makeRelationshipEdge({
      category: "social",
      type: "distrusts",
      ...SIDES.ciriFirst,
    });

    expect(isRelationshipPairMatch({ edge: sameDirection, identity: IDENTITIES.distrust })).toBe(
      true,
    );
    expect(isRelationshipPairMatch({ edge: reversed, identity: IDENTITIES.distrust })).toBe(false);
  });

  it("does not match a custom type with another name", () => {
    expect(
      isRelationshipPairMatch({
        edge: customEdge("побратими"),
        identity: IDENTITIES.brothersInArms,
      }),
    ).toBe(false);
  });

  it("matches a custom type whose name differs only in case and spaces", () => {
    expect(
      isRelationshipPairMatch({
        edge: customEdge("  Брати   по ЗБРОЇ "),
        identity: IDENTITIES.brothersInArms,
      }),
    ).toBe(true);
  });

  it("does not match a relationship whose type is hidden", () => {
    const hidden = makeMaskedRelationshipEdge(SIDES.geraltFirst);

    expect(isRelationshipPairMatch({ edge: hidden, identity: IDENTITIES.guardianship })).toBe(
      false,
    );
  });

  it("does not match another catalog type between the same sides", () => {
    const mentorship = makeRelationshipEdge({
      category: "mentorship",
      type: "mentor_of",
      ...SIDES.geraltFirst,
    });

    expect(isRelationshipPairMatch({ edge: mentorship, identity: IDENTITIES.guardianship })).toBe(
      false,
    );
  });
});

describe("findRelationshipPairMatches", () => {
  const match = makeRelationshipListItem({
    relationship: makeRelationshipEdge({ id: "rel-ward", type: "ward_of", ...SIDES.ciriFirst }),
  });
  const otherType = makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      category: "mentorship",
      id: "rel-mentor",
      type: "mentor_of",
      ...SIDES.geraltFirst,
    }),
  });
  const hidden = makeRelationshipListItem({
    relationship: makeMaskedRelationshipEdge({ id: "rel-hidden", ...SIDES.geraltFirst }),
  });

  it("keeps only the items that match the identity", () => {
    expect(
      findRelationshipPairMatches({
        identity: IDENTITIES.guardianship,
        items: [otherType, match, hidden],
      }),
    ).toEqual([match]);
  });

  it("finds nothing while there is no identity yet", () => {
    expect(findRelationshipPairMatches({ identity: null, items: [match] })).toEqual([]);
  });
});

describe("toRelationshipDuplicateCandidate", () => {
  it("takes the type, direction, custom name and sides of a visible relationship", () => {
    expect(toRelationshipDuplicateCandidate(customEdge("побратими"))).toEqual({
      customType: "побратими",
      directionality: "directed",
      id: RELATIONSHIP_FIXTURE.relationshipId,
      sourceCharacterId: GERALT.id,
      targetCharacterId: CIRI.id,
      type: "custom",
    });
  });

  it("gives no candidate for a relationship whose type and direction are hidden", () => {
    expect(toRelationshipDuplicateCandidate(makeMaskedRelationshipEdge())).toBeNull();
  });
});
