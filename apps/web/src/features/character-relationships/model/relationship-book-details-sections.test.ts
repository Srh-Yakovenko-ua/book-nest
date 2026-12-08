import { describe, expect, it } from "vitest";

import type { RelationshipBookDetailsSection } from "./relationship-book-details-sections";
import type { RelationshipFormField } from "./relationship-form-schema";

import { toBookDetailsSections } from "./relationship-book-details-sections";

describe("toBookDetailsSections", () => {
  it.each<{ field: RelationshipFormField; sections: RelationshipBookDetailsSection[] }>([
    { field: "bookState.introducedChapter", sections: ["positions"] },
    { field: "bookState.introducedAudio", sections: ["positions"] },
    { field: "bookState.endedChapter", sections: ["positions", "endings"] },
    { field: "bookState.endedPage", sections: ["positions", "endings"] },
    { field: "bookState.isDescriptionSpoiler", sections: ["spoilers"] },
  ])("R10 opens the sections that hold $field", ({ field, sections }) => {
    expect(toBookDetailsSections([field])).toEqual(sections);
  });

  it("R10 opens the sections in form order whatever order the errors come in", () => {
    expect(
      toBookDetailsSections([
        "bookState.hideRelationshipAsSpoiler",
        "bookState.endedChapter",
        "bookState.status",
      ]),
    ).toEqual(["state", "positions", "endings", "spoilers"]);
  });

  it("R04 opens no book section for the general relationship fields", () => {
    expect(
      toBookDetailsSections([
        "type",
        "customType",
        "category",
        "isCanonical",
        "sourceLabel",
        "targetLabel",
        "bookId",
      ]),
    ).toEqual([]);
  });
});
