import type {
  CharacterGender,
  Nullable,
  RelationshipCategory,
  RelationshipType,
} from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type { RelationshipPairEdge } from "./relationship-pair-presentation";
import type {
  RelationshipPairLabel,
  RelationshipPairLabelInput,
  RelationshipPairParticipant,
} from "./use-relationship-pair-label";

import { toRelationshipPairEdge } from "./relationship-pair-presentation";
import {
  makeRelationshipEdge,
  makeRelationshipGraphEdge,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";

type SymmetricPair = {
  category: RelationshipCategory;
  firstGender: Nullable<CharacterGender>;
  secondGender: Nullable<CharacterGender>;
  type: RelationshipType;
};

const CHARACTER = {
  brother: "b1b1b1b1-0000-4000-8000-000000000001",
  daughter: "d2d2d2d2-0000-4000-8000-000000000002",
  father: "f3f3f3f3-0000-4000-8000-000000000003",
  mother: "a4a4a4a4-0000-4000-8000-000000000004",
  sister: "c5c5c5c5-0000-4000-8000-000000000005",
  son: "e6e6e6e6-0000-4000-8000-000000000006",
} as const;

const PAIR_GENDERS = ["female", "male", null] as const;

const relationships = messages.relationships;

function fixturePairLabelOf(edge: RelationshipPairEdge): RelationshipPairLabel {
  return pairLabelOf({
    edge,
    first: { id: RELATIONSHIP_FIXTURE.geralt.id },
    second: { id: RELATIONSHIP_FIXTURE.ciri.id },
  });
}

function pairEdge(overrides: Partial<RelationshipPairEdge> = {}): RelationshipPairEdge {
  return {
    category: "family",
    customType: null,
    directionality: "directed",
    sourceId: CHARACTER.father,
    targetId: CHARACTER.son,
    type: "biological_parent_of",
    typeHidden: false,
    ...overrides,
  };
}

function pairLabelOf(input: RelationshipPairLabelInput): RelationshipPairLabel {
  const { result } = renderHook(() => useRelationshipPairLabel(), { wrapper });
  return result.current(input);
}

function symmetricPairLabelOf({
  category,
  firstGender,
  secondGender,
  type,
}: SymmetricPair): RelationshipPairLabel {
  return pairLabelOf({
    edge: pairEdge({
      category,
      directionality: "symmetric",
      sourceId: CHARACTER.brother,
      targetId: CHARACTER.sister,
      type,
    }),
    first: { gender: firstGender, id: CHARACTER.brother },
    second: { gender: secondGender, id: CHARACTER.sister },
  });
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useRelationshipPairLabel for a directed family pair", () => {
  it("labels a father and son pair from the father's side", () => {
    const label = pairLabelOf({
      edge: pairEdge(),
      first: { gender: "male", id: CHARACTER.father },
      second: { gender: "male", id: CHARACTER.son },
    });

    expect(label).toEqual({
      category: relationships.kinship.blood,
      roles: [
        { label: "Батько", participantId: CHARACTER.father },
        { label: "Син", participantId: CHARACTER.son },
      ],
      title: "Батько та син",
      tone: "family",
    });
  });

  it("reads a mother and daughter pair from the daughter's side", () => {
    const label = pairLabelOf({
      edge: pairEdge({ sourceId: CHARACTER.mother, targetId: CHARACTER.daughter }),
      first: { gender: "female", id: CHARACTER.daughter },
      second: { gender: "female", id: CHARACTER.mother },
    });

    expect(label).toMatchObject({
      roles: [
        { label: "Донька", participantId: CHARACTER.daughter },
        { label: "Мати", participantId: CHARACTER.mother },
      ],
      title: "Донька та мати",
    });
  });

  it.each<{
    expected: string;
    first: RelationshipPairParticipant;
    second: RelationshipPairParticipant;
  }>([
    {
      expected: "Батько чи мати та дитина",
      first: { id: CHARACTER.father },
      second: { id: CHARACTER.son },
    },
    {
      expected: "Батько чи мати та дитина",
      first: { gender: null, id: CHARACTER.father },
      second: { gender: null, id: CHARACTER.son },
    },
    {
      expected: "Батько та дитина",
      first: { gender: "male", id: CHARACTER.father },
      second: { gender: null, id: CHARACTER.son },
    },
    {
      expected: "Батько чи мати та син",
      first: { id: CHARACTER.father },
      second: { gender: "male", id: CHARACTER.son },
    },
  ])("falls back to the neutral wording in $expected", ({ expected, first, second }) => {
    expect(pairLabelOf({ edge: pairEdge(), first, second }).title).toBe(expected);
  });

  it("names both roles neutrally when neither gender is known", () => {
    const label = pairLabelOf({
      edge: pairEdge(),
      first: { id: CHARACTER.father },
      second: { gender: null, id: CHARACTER.son },
    });

    expect(label.roles).toEqual([
      { label: "Батько чи мати", participantId: CHARACTER.father },
      { label: "Дитина", participantId: CHARACTER.son },
    ]);
  });

  it("titles a mentor and pupil pair from the mentor's side", () => {
    const label = pairLabelOf({
      edge: pairEdge({ category: "mentorship", type: "mentor_of" }),
      first: { gender: "male", id: CHARACTER.father },
      second: { gender: "male", id: CHARACTER.son },
    });

    expect(label.title).toBe("Наставник та учень");
  });
});

describe("useRelationshipPairLabel for half siblings", () => {
  it("titles a half brother and sister by one shared parent", () => {
    const label = symmetricPairLabelOf({
      category: "family",
      firstGender: "male",
      secondGender: "female",
      type: "half_sibling_of",
    });

    expect(label.title).toBe("Брат і сестра по одному з батьків");
  });

  it.each(
    PAIR_GENDERS.flatMap((firstGender) =>
      PAIR_GENDERS.map((secondGender) => ({ firstGender, secondGender })),
    ),
  )(
    "never calls $firstGender and $secondGender half siblings paternal or maternal",
    ({ firstGender, secondGender }) => {
      const label = symmetricPairLabelOf({
        category: "family",
        firstGender,
        secondGender,
        type: "half_sibling_of",
      });

      expect(label.title).toMatch(/по одному з батьків$/u);
      expect(label.title).not.toMatch(/єдинокровн|єдиноутробн/iu);
    },
  );
});

describe("useRelationshipPairLabel for a symmetric pair", () => {
  it.each<SymmetricPair & { categoryLabel: string; title: string }>([
    {
      category: "conflict",
      categoryLabel: relationships.categories.conflict,
      firstGender: "male",
      secondGender: "male",
      title: "Вороги",
      type: "enemy_of",
    },
    {
      category: "social",
      categoryLabel: relationships.categories.social,
      firstGender: "male",
      secondGender: "male",
      title: "Союзники",
      type: "ally_of",
    },
    {
      category: "social",
      categoryLabel: relationships.categories.social,
      firstGender: null,
      secondGender: null,
      title: "Союзники",
      type: "ally_of",
    },
    {
      category: "social",
      categoryLabel: relationships.categories.social,
      firstGender: "male",
      secondGender: "female",
      title: "Друзі",
      type: "friend_of",
    },
    {
      category: "family",
      categoryLabel: relationships.categories.family,
      firstGender: "male",
      secondGender: "female",
      title: "Подружжя",
      type: "spouse_of",
    },
  ])(
    "titles $type between $firstGender and $secondGender as $title",
    ({ categoryLabel, title, ...pair }) => {
      expect(symmetricPairLabelOf(pair)).toMatchObject({ category: categoryLabel, title });
    },
  );

  it("lists no roles for spouses", () => {
    const label = symmetricPairLabelOf({
      category: "family",
      firstGender: "male",
      secondGender: "female",
      type: "spouse_of",
    });

    expect(label).toMatchObject({ roles: [] });
  });
});

describe("useRelationshipPairLabel kinship caption", () => {
  it.each<{ caption: string; type: RelationshipType }>([
    { caption: relationships.kinship.blood, type: "biological_parent_of" },
    { caption: relationships.kinship.blood, type: "sibling_of" },
    { caption: relationships.kinship.blood, type: "twin_of" },
    { caption: relationships.kinship.blood, type: "ancestor_of" },
    { caption: relationships.kinship.adoptive, type: "adoptive_parent_of" },
    { caption: relationships.kinship.adoptive, type: "adoptive_child_of" },
    { caption: relationships.kinship.step, type: "step_parent_of" },
    { caption: relationships.kinship.step, type: "step_sibling_of" },
  ])("captions a family $type pair as $caption", ({ caption, type }) => {
    const label = pairLabelOf({
      edge: pairEdge({ type }),
      first: { gender: "male", id: CHARACTER.father },
      second: { gender: "male", id: CHARACTER.son },
    });

    expect(label.category).toBe(caption);
  });

  it.each<RelationshipType>(["spouse_of", "ex_spouse_of", "guardian_of", "ward_of", "relative_of"])(
    "keeps the family caption for %s",
    (type) => {
      const label = pairLabelOf({
        edge: pairEdge({ type }),
        first: { gender: "male", id: CHARACTER.father },
        second: { gender: "male", id: CHARACTER.son },
      });

      expect(label.category).toBe(relationships.categories.family);
    },
  );

  it("keeps the family caption for a custom family type", () => {
    const label = pairLabelOf({
      edge: pairEdge({ customType: "Побратими", type: "custom" }),
      first: { id: CHARACTER.father },
      second: { id: CHARACTER.son },
    });

    expect(label.category).toBe(relationships.categories.family);
  });

  it("keeps the category caption for a kin type filed outside the family", () => {
    const label = pairLabelOf({
      edge: pairEdge({ category: "social", type: "sibling_of" }),
      first: { gender: "male", id: CHARACTER.brother },
      second: { gender: "female", id: CHARACTER.sister },
    });

    expect(label.category).toBe(relationships.categories.social);
  });
});

describe("useRelationshipPairLabel for a one-way type", () => {
  const distrust = pairEdge({
    category: "social",
    sourceId: CHARACTER.brother,
    targetId: CHARACTER.sister,
    type: "distrusts",
  });

  it("titles the pair by the type itself", () => {
    const label = pairLabelOf({
      edge: distrust,
      first: { gender: "male", id: CHARACTER.brother },
      second: { gender: "female", id: CHARACTER.sister },
    });

    expect(label.title).toBe(relationships.types.distrusts);
  });

  it("names the target side by its reverse label instead of an invented inverse", () => {
    const label = pairLabelOf({
      edge: distrust,
      first: { gender: "male", id: CHARACTER.brother },
      second: { gender: "female", id: CHARACTER.sister },
    });

    expect(label.roles).toEqual([
      { label: relationships.types.distrusts, participantId: CHARACTER.brother },
      { label: relationships.reverseTypes.distrusts, participantId: CHARACTER.sister },
    ]);
  });
});

describe("useRelationshipPairLabel for a custom type", () => {
  it("titles the pair by its trimmed custom name", () => {
    const edge = toRelationshipPairEdge(
      makeRelationshipEdge({
        category: "custom",
        customType: "  Присяжні брати  ",
        directionality: "symmetric",
        type: "custom",
      }),
    );

    expect(fixturePairLabelOf(edge).title).toBe("Присяжні брати");
  });

  it.each<{ case: string; edge: RelationshipPairEdge }>([
    {
      case: "an empty custom name",
      edge: toRelationshipPairEdge(
        makeRelationshipEdge({ category: "romantic", customType: "", type: "custom" }),
      ),
    },
    {
      case: "a blank custom name",
      edge: toRelationshipPairEdge(
        makeRelationshipEdge({ category: "romantic", customType: "   ", type: "custom" }),
      ),
    },
    {
      case: "a graph edge",
      edge: toRelationshipPairEdge(
        makeRelationshipGraphEdge({ category: "romantic", type: "custom" }),
      ),
    },
  ])("falls back to the neutral custom title for $case", ({ edge }) => {
    expect(fixturePairLabelOf(edge).title).toBe(relationships.types.custom);
  });
});

describe("useRelationshipPairLabel for a hidden pair", () => {
  it.each<{ case: string; edge: RelationshipPairEdge }>([
    { case: "the type is hidden", edge: pairEdge({ typeHidden: true }) },
    { case: "the type is unknown", edge: pairEdge({ type: null }) },
  ])("masks the type, category and roles when $case", ({ edge }) => {
    const label = pairLabelOf({
      edge,
      first: { gender: "male", id: CHARACTER.father },
      second: { gender: "male", id: CHARACTER.son },
    });

    expect(label).toEqual({
      category: null,
      roles: [],
      title: relationships.workspace.connection.hidden,
      tone: "masked",
    });
  });
});
