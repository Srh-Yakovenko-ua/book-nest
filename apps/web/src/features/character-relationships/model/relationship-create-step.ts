import type { Nullable } from "@app/shared";

import type { RelationshipBookDetailsSection } from "./relationship-book-details-sections";
import type { RelationshipCreateBookContext } from "./relationship-book-step";
import type { RelationshipFormField, RelationshipParticipant } from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

import { BOOK_DETAILS, toBookDetailsSections } from "./relationship-book-details-sections";

export type RelationshipCreateBookContextKind = RelationshipCreateBookContext["kind"];

export type RelationshipCreateErrorReveal = {
  focus: RelationshipCreateFocusTarget;
  sections: readonly RelationshipBookDetailsSection[];
};

export type RelationshipCreateFocusTarget =
  | { field: RelationshipFormField; kind: "field" }
  | { kind: "pair" }
  | { kind: "root" }
  | { kind: "status" };

const CREATE_EDGE_FIELDS = [
  "bookId",
  "source",
  "target",
  "type",
  "category",
  "customType",
  "directionality",
] as const satisfies readonly RelationshipFormField[];

const CREATE_FIELD_ORDER = [
  ...CREATE_EDGE_FIELDS,
  ...BOOK_DETAILS.fields,
] as const satisfies readonly RelationshipFormField[];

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
    sections: toBookDetailsSections(orderedFields),
  };
}

export function toCreateErrorFields(
  hasError: (field: RelationshipFormField) => boolean,
): RelationshipFormField[] {
  return CREATE_FIELD_ORDER.filter(hasError);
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
    case "bookState.status":
      return { kind: "status" };
    case "category":
    case "directionality":
      return { field: "type", kind: "field" };
    default:
      return { field, kind: "field" };
  }
}
