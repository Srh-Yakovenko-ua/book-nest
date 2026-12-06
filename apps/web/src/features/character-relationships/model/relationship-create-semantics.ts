import type {
  CreateCharacterRelationship,
  Nullable,
  RelationshipCategory,
  RelationshipDirectionality,
  RelationshipType,
} from "@app/shared";

import {
  CHARACTER_RELATIONSHIP_CUSTOM_TYPE_LIMITS,
  collapseSpaces,
  CreateCharacterRelationshipSchema,
  getInverseRelationshipType,
  getRelationshipTypeCategory,
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
  normalizeName,
} from "@app/shared";

import type {
  RelationshipBookStateFormInput,
  RelationshipFormField,
  RelationshipFormInput,
  RelationshipParticipant,
} from "./relationship-form-schema";
import type { RelationshipRoleEdge } from "./relationship-pair-presentation";

import {
  resolveRelationshipDirectionality,
  toRelationshipBookStateInput,
} from "./relationship-form-input";

export const CREATE_ORIENTATIONS = ["forward", "reverse"] as const;

export type CreateOrientation = (typeof CREATE_ORIENTATIONS)[number];

export type RelationshipCreateDraft = Pick<
  RelationshipFormInput,
  "bookId" | "customType" | "directionality" | "source" | "target" | "type"
>;

export type RelationshipCreateEdge = Omit<RelationshipCreateSemantics, "bookId">;

export type RelationshipCreateSemantics = {
  bookId: string;
  category: RelationshipCategory;
  customName: Nullable<string>;
  directionality: RelationshipDirectionality;
  orientation: CreateOrientation;
  participantA: RelationshipParticipant;
  participantB: RelationshipParticipant;
  type: RelationshipType;
};

export type RelationshipRoleChoice =
  | { kind: "roles"; options: RelationshipRoleOptions }
  | { kind: "sentences"; options: RelationshipRoleOptions }
  | { kind: "statement"; option: RelationshipRoleOption };

export type RelationshipRoleChoiceInput = {
  customName: Nullable<string>;
  directionality: RelationshipDirectionality;
  participantA: RelationshipParticipant;
  participantB: RelationshipParticipant;
  type: RelationshipType;
};

export type RelationshipRoleOption = {
  edge: RelationshipRoleEdge;
  orientation: CreateOrientation;
};

export type RelationshipRoleOptions = readonly [RelationshipRoleOption, RelationshipRoleOption];

type EffectiveCreateEndpoints<TParticipant> = {
  source: TParticipant;
  target: TParticipant;
};

type ParticipantSlot = Extract<RelationshipFormField, "source" | "target">;

export function invertCreateOrientation(orientation: CreateOrientation): CreateOrientation {
  return orientation === "forward" ? "reverse" : "forward";
}

export function toCreateOrientation(value: string): Nullable<CreateOrientation> {
  return CREATE_ORIENTATIONS.find((orientation) => orientation === value) ?? null;
}

export function toCreateRelationshipRequest({
  allowFamilyCycle,
  bookState,
  semantics,
}: {
  allowFamilyCycle: boolean;
  bookState: RelationshipBookStateFormInput;
  semantics: RelationshipCreateSemantics;
}): CreateCharacterRelationship {
  const { source, target } = toEffectiveCreateEndpoints(semantics);
  return CreateCharacterRelationshipSchema.parse({
    allowFamilyCycle,
    category: semantics.category,
    customType: semantics.customName,
    directionality: semantics.directionality,
    initialBookStates: [{ ...toRelationshipBookStateInput(bookState), bookId: semantics.bookId }],
    isCanonical: false,
    sourceCharacterId: source.id,
    sourceLabel: null,
    targetCharacterId: target.id,
    targetLabel: null,
    type: semantics.type,
  });
}

export function toEffectiveCreateEdgeSignature(
  semantics: Nullable<RelationshipCreateSemantics>,
): string {
  if (semantics === null) return "";
  const { source, target } = toEffectiveCreateEndpoints(semantics);
  const endpointIds =
    semantics.directionality === "symmetric"
      ? [source.id, target.id].sort((left, right) => left.localeCompare(right))
      : [source.id, target.id];
  return JSON.stringify([
    ...endpointIds,
    semantics.directionality,
    semantics.category,
    semantics.type,
    semantics.customName === null ? null : normalizeName(semantics.customName),
    semantics.bookId,
  ]);
}

export function toEffectiveCreateEndpoints<TParticipant>({
  directionality,
  orientation,
  participantA,
  participantB,
}: {
  directionality: RelationshipDirectionality;
  orientation: CreateOrientation;
  participantA: TParticipant;
  participantB: TParticipant;
}): EffectiveCreateEndpoints<TParticipant> {
  return directionality === "directed" && orientation === "reverse"
    ? { source: participantB, target: participantA }
    : { source: participantA, target: participantB };
}

export function toRelationshipCreateEdge({
  draft,
  orientation,
}: {
  draft: Omit<RelationshipCreateDraft, "bookId">;
  orientation: CreateOrientation;
}): Nullable<RelationshipCreateEdge> {
  const { source: participantA, target: participantB, type } = draft;
  if (participantA === null || participantB === null || type === null) return null;
  if (participantA.id === participantB.id) return null;
  const pair = { orientation, participantA, participantB };
  if (isCatalogRelationshipType(type)) {
    return {
      ...pair,
      category: getRelationshipTypeCategory(type),
      customName: null,
      directionality: getRelationshipTypeDirectionality(type),
      type,
    };
  }
  const customName = collapseSpaces(draft.customType);
  if (
    customName.length === 0 ||
    customName.length > CHARACTER_RELATIONSHIP_CUSTOM_TYPE_LIMITS.nameMax
  ) {
    return null;
  }
  return { ...pair, category: "custom", customName, directionality: draft.directionality, type };
}

export function toRelationshipCreateSemantics({
  draft,
  orientation,
}: {
  draft: RelationshipCreateDraft;
  orientation: CreateOrientation;
}): Nullable<RelationshipCreateSemantics> {
  if (draft.bookId === null) return null;
  const edge = toRelationshipCreateEdge({ draft, orientation });
  return edge === null ? null : { ...edge, bookId: draft.bookId };
}

export function toRelationshipRoleChoice(
  input: RelationshipRoleChoiceInput,
): RelationshipRoleChoice {
  const directionality = resolveRelationshipDirectionality({
    directionality: input.directionality,
    type: input.type,
  });
  if (directionality === "symmetric") {
    return { kind: "statement", option: toRoleOption({ input, orientation: "forward" }) };
  }
  const options = [
    toRoleOption({ input, orientation: "forward" }),
    toRoleOption({ input, orientation: "reverse" }),
  ] as const;
  return isOneWayRelationshipType(input.type)
    ? { kind: "sentences", options }
    : { kind: "roles", options };
}

export function toVisibleCreateParticipantField({
  directionality,
  field,
  orientation,
}: {
  directionality: RelationshipDirectionality;
  field: RelationshipFormField;
  orientation: CreateOrientation;
}): RelationshipFormField {
  if (field !== "source" && field !== "target") return field;
  const visibleSlots = toEffectiveCreateEndpoints<ParticipantSlot>({
    directionality,
    orientation,
    participantA: "source",
    participantB: "target",
  });
  return field === "source" ? visibleSlots.source : visibleSlots.target;
}

function isOneWayRelationshipType(type: RelationshipType): boolean {
  return isCatalogRelationshipType(type) && getInverseRelationshipType(type) === null;
}

function toRoleOption({
  input,
  orientation,
}: {
  input: RelationshipRoleChoiceInput;
  orientation: CreateOrientation;
}): RelationshipRoleOption {
  const { customName, participantA, participantB, type } = input;
  const directionality = resolveRelationshipDirectionality({
    directionality: input.directionality,
    type,
  });
  const { source, target } = toEffectiveCreateEndpoints({
    directionality,
    orientation,
    participantA,
    participantB,
  });
  return {
    edge: {
      category: isCatalogRelationshipType(type) ? getRelationshipTypeCategory(type) : "custom",
      customType: customName,
      directionality,
      sourceId: source.id,
      sourceLabel: null,
      targetId: target.id,
      targetLabel: null,
      type,
      typeHidden: false,
    },
    orientation,
  };
}
