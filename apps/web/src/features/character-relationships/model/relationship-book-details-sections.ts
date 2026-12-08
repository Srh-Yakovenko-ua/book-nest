import type { RelationshipFormField } from "./relationship-form-schema";

export type RelationshipBookDetailsSection = "endings" | "positions" | "spoilers" | "state";

export type RelationshipBookDetailsSections = Record<RelationshipBookDetailsSection, boolean>;

const BOOK_DETAILS_FIELDS = {
  ended: ["bookState.endedChapter", "bookState.endedPage", "bookState.endedAudio"],
  introduced: [
    "bookState.introducedChapter",
    "bookState.introducedPage",
    "bookState.introducedAudio",
  ],
  spoilers: [
    "bookState.isTypeSpoiler",
    "bookState.isDescriptionSpoiler",
    "bookState.hideRelationshipAsSpoiler",
  ],
  state: ["bookState.status", "bookState.description"],
} as const satisfies Record<string, readonly RelationshipFormField[]>;

export const BOOK_DETAILS = {
  closedSections: { endings: false, positions: false, spoilers: false, state: false },
  fields: [
    ...BOOK_DETAILS_FIELDS.state,
    ...BOOK_DETAILS_FIELDS.introduced,
    ...BOOK_DETAILS_FIELDS.ended,
    ...BOOK_DETAILS_FIELDS.spoilers,
  ],
  sectionFields: {
    endings: BOOK_DETAILS_FIELDS.ended,
    positions: [...BOOK_DETAILS_FIELDS.introduced, ...BOOK_DETAILS_FIELDS.ended],
    spoilers: BOOK_DETAILS_FIELDS.spoilers,
    state: BOOK_DETAILS_FIELDS.state,
  },
  sections: ["state", "positions", "endings", "spoilers"],
} as const satisfies {
  closedSections: RelationshipBookDetailsSections;
  fields: readonly RelationshipFormField[];
  sectionFields: Record<RelationshipBookDetailsSection, readonly RelationshipFormField[]>;
  sections: readonly RelationshipBookDetailsSection[];
};

export function toBookDetailsSections(
  fields: readonly RelationshipFormField[],
): RelationshipBookDetailsSection[] {
  return BOOK_DETAILS.sections.filter((section) =>
    BOOK_DETAILS.sectionFields[section].some((sectionField) => fields.includes(sectionField)),
  );
}
