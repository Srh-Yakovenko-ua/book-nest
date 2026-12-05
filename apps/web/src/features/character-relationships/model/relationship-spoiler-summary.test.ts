import { describe, expect, it } from "vitest";

import type { RelationshipSpoilerSummary } from "./relationship-spoiler-summary";

import { toRelationshipSpoilerSummary } from "./relationship-spoiler-summary";

type SpoilerFlagsCase = {
  isDescriptionSpoiler: boolean;
  isTypeSpoiler: boolean;
  name: string;
};

describe("toRelationshipSpoilerSummary", () => {
  it.each<SpoilerFlagsCase & { summary: RelationshipSpoilerSummary }>([
    {
      isDescriptionSpoiler: false,
      isTypeSpoiler: false,
      name: "nothing",
      summary: "none",
    },
    {
      isDescriptionSpoiler: false,
      isTypeSpoiler: true,
      name: "only the type",
      summary: "type",
    },
    {
      isDescriptionSpoiler: true,
      isTypeSpoiler: false,
      name: "only the description",
      summary: "description",
    },
    {
      isDescriptionSpoiler: true,
      isTypeSpoiler: true,
      name: "the type and the description",
      summary: "typeAndDescription",
    },
  ])("sums up $name hidden as $summary", ({ isDescriptionSpoiler, isTypeSpoiler, summary }) => {
    const flags = { hideRelationshipAsSpoiler: false, isDescriptionSpoiler, isTypeSpoiler };

    expect(toRelationshipSpoilerSummary(flags)).toBe(summary);
  });

  it.each<SpoilerFlagsCase>([
    { isDescriptionSpoiler: false, isTypeSpoiler: false, name: "no other flag" },
    { isDescriptionSpoiler: false, isTypeSpoiler: true, name: "the type flag" },
    { isDescriptionSpoiler: true, isTypeSpoiler: false, name: "the description flag" },
    { isDescriptionSpoiler: true, isTypeSpoiler: true, name: "both other flags" },
  ])(
    "sums up a hidden whole relationship as wholeRelationship over $name",
    ({ isDescriptionSpoiler, isTypeSpoiler }) => {
      const flags = { hideRelationshipAsSpoiler: true, isDescriptionSpoiler, isTypeSpoiler };

      expect(toRelationshipSpoilerSummary(flags)).toBe("wholeRelationship");
    },
  );
});
