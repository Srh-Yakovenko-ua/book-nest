import type { CharacterGender, Nullable, SafeRelationshipEdgeView } from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";
import { useRelationshipCounterpartRole } from "./use-relationship-counterpart-role";

type CounterpartRoleCase = {
  name: string;
  relationship: SafeRelationshipEdgeView;
  role: string;
};

const FOCUS = makeRelationshipParticipant(RELATIONSHIP_FIXTURE.geralt);

const CUSTOM_ROLE = {
  expected: "Наставник із Каер Морхену",
  name: "наставник із Каер Морхену",
} as const;

function counterpart(gender: Nullable<CharacterGender>) {
  return makeRelationshipParticipant({ ...RELATIONSHIP_FIXTURE.yennefer, gender });
}

function counterpartRoleOf(relationship: SafeRelationshipEdgeView): Nullable<string> {
  const { result } = renderHook(() => useRelationshipCounterpartRole(), { wrapper });
  return result.current({ focusCharacterId: FOCUS.id, relationship });
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useRelationshipCounterpartRole for family relationships", () => {
  it.each<CounterpartRoleCase>([
    {
      name: "a daughter of the focus character",
      relationship: makeRelationshipEdge({
        source: FOCUS,
        target: counterpart("female"),
        type: "biological_parent_of",
      }),
      role: "Донька",
    },
    {
      name: "the mother of the focus character",
      relationship: makeRelationshipEdge({
        source: counterpart("female"),
        target: FOCUS,
        type: "biological_parent_of",
      }),
      role: "Мати",
    },
    {
      name: "the father of the focus character",
      relationship: makeRelationshipEdge({
        source: counterpart("male"),
        target: FOCUS,
        type: "biological_parent_of",
      }),
      role: "Батько",
    },
    {
      name: "a parent of unknown gender",
      relationship: makeRelationshipEdge({
        source: counterpart(null),
        target: FOCUS,
        type: "biological_parent_of",
      }),
      role: "Батько чи мати",
    },
    {
      name: "a parent whose gender was never sent",
      relationship: makeRelationshipEdge({
        source: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.yennefer),
        target: FOCUS,
        type: "biological_parent_of",
      }),
      role: "Батько чи мати",
    },
    {
      name: "the stepmother of the focus character",
      relationship: makeRelationshipEdge({
        source: counterpart("female"),
        target: FOCUS,
        type: "step_parent_of",
      }),
      role: "Мачуха",
    },
    {
      name: "the husband of the focus character",
      relationship: makeRelationshipEdge({
        directionality: "symmetric",
        source: FOCUS,
        target: counterpart("male"),
        type: "spouse_of",
      }),
      role: "Чоловік",
    },
  ])("names $name", ({ relationship, role }) => {
    expect(counterpartRoleOf(relationship)).toBe(role);
  });
});

describe("useRelationshipCounterpartRole for half siblings", () => {
  it.each<CounterpartRoleCase>([
    {
      name: "a half brother",
      relationship: makeRelationshipEdge({
        directionality: "symmetric",
        source: FOCUS,
        target: counterpart("male"),
        type: "half_sibling_of",
      }),
      role: "Брат по одному з батьків",
    },
    {
      name: "a half sister listed as the source",
      relationship: makeRelationshipEdge({
        directionality: "symmetric",
        source: counterpart("female"),
        target: FOCUS,
        type: "half_sibling_of",
      }),
      role: "Сестра по одному з батьків",
    },
    {
      name: "a half sibling of unknown gender",
      relationship: makeRelationshipEdge({
        directionality: "symmetric",
        source: FOCUS,
        target: counterpart(null),
        type: "half_sibling_of",
      }),
      role: "Брат чи сестра по одному з батьків",
    },
  ])("names $name", ({ relationship, role }) => {
    expect(counterpartRoleOf(relationship)).toBe(role);
  });
});

describe("useRelationshipCounterpartRole outside kinship", () => {
  it("names an enemy by the relationship type whatever the gender", () => {
    expect(
      counterpartRoleOf(
        makeRelationshipEdge({
          category: "conflict",
          directionality: "symmetric",
          source: FOCUS,
          target: counterpart("female"),
          type: "enemy_of",
        }),
      ),
    ).toBe(messages.relationships.types.enemy_of);
  });

  it.each<CounterpartRoleCase>([
    {
      name: "the source of a directed custom relationship",
      relationship: makeRelationshipEdge({
        category: "social",
        customType: CUSTOM_ROLE.name,
        source: counterpart("male"),
        target: FOCUS,
        type: "custom",
      }),
      role: CUSTOM_ROLE.expected,
    },
    {
      name: "the target of a directed custom relationship",
      relationship: makeRelationshipEdge({
        category: "social",
        customType: CUSTOM_ROLE.name,
        source: FOCUS,
        target: counterpart("male"),
        type: "custom",
      }),
      role: CUSTOM_ROLE.expected,
    },
    {
      name: "either side of a symmetric custom relationship",
      relationship: makeRelationshipEdge({
        category: "social",
        customType: CUSTOM_ROLE.name,
        directionality: "symmetric",
        source: FOCUS,
        target: counterpart("male"),
        type: "custom",
      }),
      role: CUSTOM_ROLE.expected,
    },
  ])("names $name by its custom name in sentence case", ({ relationship, role }) => {
    expect(counterpartRoleOf(relationship)).toBe(role);
  });

  it("names no role when the relationship type is hidden", () => {
    expect(
      counterpartRoleOf(
        makeMaskedRelationshipEdge({ source: FOCUS, target: counterpart("female") }),
      ),
    ).toBeNull();
  });
});
