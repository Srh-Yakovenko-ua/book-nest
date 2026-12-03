import {
  getInverseRelationshipType,
  isCatalogRelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";
import { describe, expect, it } from "vitest";

import enMessages from "@/messages/en.json";
import ukMessages from "@/messages/uk.json";

const NO_INVERSE_TYPES = RelationshipTypeSchema.options.flatMap((type) =>
  isCatalogRelationshipType(type) && getInverseRelationshipType(type) === null ? [type] : [],
);

function labelledTypes(reverseTypes: Record<string, string>): string[] {
  return Object.entries(reverseTypes).flatMap(([type, label]) =>
    label.trim() === "" ? [] : [type],
  );
}

describe("relationships.reverseTypes", () => {
  it("covers the seven directed types the catalog gives no inverse", () => {
    expect(NO_INVERSE_TYPES).toEqual(
      expect.arrayContaining([
        "distrusts",
        "trusted_by",
        "opposes",
        "clone_of",
        "reincarnation_of",
        "romantic_interest_of",
        "unrequited_love_for",
      ]),
    );
  });

  it.each([
    { locale: "uk", reverseTypes: ukMessages.relationships.reverseTypes },
    { locale: "en", reverseTypes: enMessages.relationships.reverseTypes },
  ])("gives every type without an inverse a reverse label in $locale", ({ reverseTypes }) => {
    expect(labelledTypes(reverseTypes)).toEqual(expect.arrayContaining(NO_INVERSE_TYPES));
  });
});
