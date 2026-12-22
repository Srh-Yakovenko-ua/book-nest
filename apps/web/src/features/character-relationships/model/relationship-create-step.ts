import type { Nullable } from "@app/shared";

import type { RelationshipBookDetailsSection } from "./relationship-book-details-sections";
import type { RelationshipCreateBookContext } from "./relationship-book-step";
import type { RelationshipFormField, RelationshipParticipant } from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

import { BOOK_DETAILS, toBookDetailsSections } from "./relationship-book-details-sections";

export type RelationshipCounterpartIds = {
  source: Nullable<string>;
  target: Nullable<string>;
};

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

type RelationshipCreatePair = {
  source: Nullable<RelationshipParticipant>;
  target: Nullable<RelationshipParticipant>;
};

export const NO_COUNTERPARTS = {
  source: null,
  target: null,
} as const satisfies RelationshipCounterpartIds;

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

export function heldCounterparts({
  focusId,
  held,
  pair,
}: {
  focusId: Nullable<string>;
  held: RelationshipCounterpartIds;
  pair: RelationshipCreatePair;
}): RelationshipCounterpartIds {
  const toHeldId = (slot: keyof RelationshipCreatePair) => {
    const participant = pair[slot];
    if (participant === null) return held[slot];
    return participant.id === focusId ? null : participant.id;
  };
  return { source: toHeldId("source"), target: toHeldId("target") };
}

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

export function restoreCounterparts({
  held,
  pair,
  roster,
}: {
  held: RelationshipCounterpartIds;
  pair: RelationshipCreatePair;
  roster: readonly RelationshipParticipant[];
}): { droppedCount: number; keptCount: number; pair: RelationshipCreatePair } {
  const taken = [pair.source?.id, pair.target?.id];
  const findEligible = (id: Nullable<string>) =>
    roster.find((participant) => participant.id === id && !taken.includes(id)) ?? null;
  const source = pair.source ?? findEligible(held.source);
  const target = pair.target ?? findEligible(held.target);
  const checked = [
    { heldId: held.source, participant: source },
    { heldId: held.target, participant: target },
  ].filter(({ heldId }) => heldId !== null);
  const droppedCount = checked.filter(({ participant }) => participant === null).length;
  return { droppedCount, keptCount: checked.length - droppedCount, pair: { source, target } };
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
