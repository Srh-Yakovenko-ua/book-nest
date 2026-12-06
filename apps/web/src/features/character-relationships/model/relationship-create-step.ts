import type { Nullable } from "@app/shared";

import type { RelationshipCreateBookContext } from "./relationship-book-step";
import type { RelationshipFormField, RelationshipParticipant } from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

export const CREATE_SECTIONS = ["details", "positions", "spoilers"] as const;

export type RelationshipCreateBookContextKind = RelationshipCreateBookContext["kind"];

export type RelationshipCreateErrorReveal = {
  focus: RelationshipCreateFocusTarget;
  sections: readonly RelationshipCreateSection[];
};

export type RelationshipCreateFocusTarget =
  | { field: RelationshipFormField; kind: "field" }
  | { kind: "details" }
  | { kind: "pair" }
  | { kind: "root" };

export type RelationshipCreateSection = (typeof CREATE_SECTIONS)[number];

export type RelationshipCreateSections = Record<RelationshipCreateSection, boolean>;

const CREATE_FIELDS = {
  edge: ["bookId", "source", "target", "type", "category", "customType", "directionality"],
  positions: [
    "bookState.introducedChapter",
    "bookState.introducedPage",
    "bookState.introducedAudio",
    "bookState.endedChapter",
    "bookState.endedPage",
    "bookState.endedAudio",
  ],
  spoilers: [
    "bookState.isTypeSpoiler",
    "bookState.isDescriptionSpoiler",
    "bookState.hideRelationshipAsSpoiler",
  ],
  state: ["bookState.status", "bookState.intensity", "bookState.description"],
} as const satisfies Record<string, readonly RelationshipFormField[]>;

const CREATE_FIELD_ORDER = [
  ...CREATE_FIELDS.edge,
  ...CREATE_FIELDS.state,
  ...CREATE_FIELDS.positions,
  ...CREATE_FIELDS.spoilers,
] as const satisfies readonly RelationshipFormField[];

const CREATE_SECTION_FIELDS = {
  details: [...CREATE_FIELDS.state, ...CREATE_FIELDS.positions, ...CREATE_FIELDS.spoilers],
  positions: CREATE_FIELDS.positions,
  spoilers: CREATE_FIELDS.spoilers,
} as const satisfies Record<RelationshipCreateSection, readonly RelationshipFormField[]>;

const CREATE_PAIR_ERROR_REASONS: ReadonlySet<RelationshipFieldErrorReason> = new Set([
  "bookContextInvalid",
  "characterNotFound",
  "selfReference",
] as const);

export function isCreatePairError({
  bookContextKind,
  field,
  reason,
}: {
  bookContextKind: RelationshipCreateBookContextKind;
  field: RelationshipFormField;
  reason: RelationshipFieldErrorReason;
}): boolean {
  if (CREATE_PAIR_ERROR_REASONS.has(reason)) return true;
  return field === "bookId" && bookContextKind !== "choice";
}

export function keepFocusParticipant({
  focusId,
  participant,
}: {
  focusId: Nullable<string>;
  participant: Nullable<RelationshipParticipant>;
}): Nullable<RelationshipParticipant> {
  return participant !== null && participant.id === focusId ? participant : null;
}

export function planCreateErrorReveal({
  bookContextKind,
  fields,
}: {
  bookContextKind: RelationshipCreateBookContextKind;
  fields: readonly RelationshipFormField[];
}): Nullable<RelationshipCreateErrorReveal> {
  const orderedFields = CREATE_FIELD_ORDER.filter((field) => fields.includes(field));
  const [firstField] = orderedFields;
  if (firstField === undefined) return null;
  return {
    focus: toCreateFocusTarget({ bookContextKind, field: firstField }),
    sections: CREATE_SECTIONS.filter((section) =>
      orderedFields.some((field) => isCreateSectionField({ field, section })),
    ),
  };
}

export function toCreateErrorFields(
  hasError: (field: RelationshipFormField) => boolean,
): RelationshipFormField[] {
  return CREATE_FIELD_ORDER.filter(hasError);
}

function isCreateSectionField({
  field,
  section,
}: {
  field: RelationshipFormField;
  section: RelationshipCreateSection;
}): boolean {
  return CREATE_SECTION_FIELDS[section].some((sectionField) => sectionField === field);
}

function toCreateFocusTarget({
  bookContextKind,
  field,
}: {
  bookContextKind: RelationshipCreateBookContextKind;
  field: RelationshipFormField;
}): RelationshipCreateFocusTarget {
  switch (field) {
    case "bookId":
      return bookContextKind === "choice" ? { field, kind: "field" } : { kind: "pair" };
    case "bookState.intensity":
    case "bookState.status":
      return { kind: "details" };
    case "category":
    case "directionality":
      return { field: "type", kind: "field" };
    default:
      return { field, kind: "field" };
  }
}
