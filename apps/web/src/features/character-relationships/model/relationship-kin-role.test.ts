import type { CharacterGender, Nullable, RelationshipType } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import {
  isHintedRelationshipKinRole,
  toRelationshipKinGender,
  toRelationshipKinRole,
} from "./relationship-kin-role";

const translateKin = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.kinRoles",
});

const KIN_GENDERS = ["female", "male", "other"] as const;

function kinLabels(type: RelationshipType): Nullable<string[]> {
  const role = toRelationshipKinRole(type);
  if (role === null) return null;
  return KIN_GENDERS.map((gender) => translateKin(role, { gender }));
}

describe("toRelationshipKinRole", () => {
  it.each<{ expected: string[]; type: RelationshipType }>([
    { expected: ["Мати", "Батько", "Батько чи мати"], type: "biological_parent_of" },
    { expected: ["Донька", "Син", "Дитина"], type: "biological_child_of" },
    { expected: ["Сестра", "Брат", "Брат чи сестра"], type: "sibling_of" },
    { expected: ["Сестра", "Брат", "Брат чи сестра"], type: "half_sibling_of" },
    {
      expected: ["Зведена сестра", "Зведений брат", "Зведений брат чи сестра"],
      type: "step_sibling_of",
    },
    { expected: ["Дружина", "Чоловік", "Чоловік чи дружина"], type: "spouse_of" },
    {
      expected: ["Прийомна мати", "Прийомний батько", "Прийомний батько чи мати"],
      type: "adoptive_parent_of",
    },
    {
      expected: ["Прийомна донька", "Прийомний син", "Прийомна дитина"],
      type: "adoptive_child_of",
    },
    { expected: ["Мачуха", "Вітчим", "Вітчим чи мачуха"], type: "step_parent_of" },
    { expected: ["Падчерка", "Пасинок", "Пасинок чи падчерка"], type: "step_child_of" },
  ])("names $type as female, male and neutral kin $expected", ({ expected, type }) => {
    expect(kinLabels(type)).toEqual(expected);
  });

  it.each<RelationshipType>(["friend_of", "custom", "ex_spouse_of", "twin_of", "guardian_of"])(
    "has no kin role for %s",
    (type) => {
      expect(toRelationshipKinRole(type)).toBeNull();
    },
  );
});

describe("toRelationshipKinGender", () => {
  it.each<{ expected: string; gender: Nullable<CharacterGender> | undefined }>([
    { expected: "female", gender: "female" },
    { expected: "male", gender: "male" },
    { expected: "other", gender: "unknown" },
    { expected: "other", gender: "non_binary" },
    { expected: "other", gender: "agender_or_na" },
    { expected: "other", gender: "custom" },
    { expected: "other", gender: undefined },
    { expected: "other", gender: null },
  ])("folds $gender into $expected", ({ expected, gender }) => {
    expect(toRelationshipKinGender(gender)).toBe(expected);
  });
});

describe("isHintedRelationshipKinRole", () => {
  it("hints the half sibling role", () => {
    const role = toRelationshipKinRole("half_sibling_of");

    expect(role === null ? null : isHintedRelationshipKinRole(role)).toBe(true);
  });

  it.each<RelationshipType>([
    "biological_parent_of",
    "biological_child_of",
    "sibling_of",
    "step_sibling_of",
    "spouse_of",
    "adoptive_parent_of",
    "adoptive_child_of",
    "step_parent_of",
    "step_child_of",
  ])("does not hint the %s role", (type) => {
    const role = toRelationshipKinRole(type);

    expect(role === null ? null : isHintedRelationshipKinRole(role)).toBe(false);
  });
});
