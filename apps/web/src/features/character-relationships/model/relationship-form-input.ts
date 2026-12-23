import type {
  CharacterRelationshipBookStateView,
  CharacterRelationshipDetailsView,
  Nullable,
  RelationshipDirectionality,
  RelationshipType,
  UpdateCharacterRelationship,
  UpsertRelationshipBookState,
} from "@app/shared";

import {
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
  UpdateCharacterRelationshipSchema,
  UpsertRelationshipBookStateSchema,
} from "@app/shared";

import { emptyToNull } from "@/lib/empty-to-null";

import type {
  RelationshipBookStateFormInput,
  RelationshipFormInput,
  RelationshipFormValues,
  RelationshipParticipant,
} from "./relationship-form-schema";

import { formatAudioPosition, parseAudioPosition } from "./relationship-audio-position";

export type RelationshipEditRoles = {
  firstLabelCharacterId: string;
  sourceCharacterId: string;
};

type RelationshipBookStateChange = {
  bookId: string;
  input: UpsertRelationshipBookState;
};

type RelationshipEdgeComparison = {
  relationship: CharacterRelationshipDetailsView;
  roles: RelationshipEditRoles;
  values: RelationshipEdgeValues;
};

type RelationshipEdgeSignatureSource = Pick<
  RelationshipFormInput,
  "category" | "customType" | "type"
> & { sourceCharacterId: string };

type RelationshipEdgeValues = Pick<
  RelationshipFormInput,
  "category" | "customType" | "isCanonical" | "sourceLabel" | "targetLabel" | "type"
>;

type RelationshipLabelPair = readonly [Nullable<string>, Nullable<string>];

export function findRelationshipBookState({
  bookId,
  relationship,
}: {
  bookId: Nullable<string>;
  relationship: CharacterRelationshipDetailsView;
}): Nullable<CharacterRelationshipBookStateView> {
  if (bookId === null) return null;
  return relationship.bookStates.find((state) => state.bookId === bookId) ?? null;
}

export function hasRelationshipEdgeChanges({
  relationship,
  roles,
  values,
}: RelationshipEdgeComparison): boolean {
  const changes = toEdgeChanges({
    relationship,
    roles,
    values: {
      ...values,
      customType: values.customType.trim(),
      sourceLabel: values.sourceLabel.trim(),
      targetLabel: values.targetLabel.trim(),
    },
  });
  return Object.keys(changes).length > 0;
}

export function relationshipBookStateDefaults(
  state: Nullable<CharacterRelationshipBookStateView>,
): RelationshipBookStateFormInput {
  return {
    description: state?.description ?? "",
    endedAudio: toAudioText(state?.endedAudioSeconds ?? null),
    endedChapter: state?.endedChapter ?? "",
    endedPage: state?.endedPage ?? null,
    hideRelationshipAsSpoiler: state?.hideRelationshipAsSpoiler ?? false,
    introducedAudio: toAudioText(state?.introducedAudioSeconds ?? null),
    introducedChapter: state?.introducedChapter ?? "",
    introducedPage: state?.introducedPage ?? null,
    isDescriptionSpoiler: state?.isDescriptionSpoiler ?? false,
    isTypeSpoiler: state?.isTypeSpoiler ?? false,
    status: state?.status ?? "active",
  };
}

export function relationshipCreateDefaults({
  bookId,
  focusCharacter,
}: {
  bookId: Nullable<string>;
  focusCharacter: Nullable<RelationshipParticipant>;
}): RelationshipFormInput {
  return {
    bookId,
    bookState: relationshipBookStateDefaults(null),
    category: "family",
    customType: "",
    directionality: "symmetric",
    isCanonical: false,
    source: focusCharacter,
    sourceLabel: "",
    target: null,
    targetLabel: "",
    type: null,
  };
}

export function relationshipEditDefaults({
  bookId,
  relationship,
}: {
  bookId: Nullable<string>;
  relationship: CharacterRelationshipDetailsView;
}): RelationshipFormInput {
  return {
    bookId,
    bookState: relationshipBookStateDefaults(findRelationshipBookState({ bookId, relationship })),
    category: relationship.category ?? "custom",
    customType: relationship.customType ?? "",
    directionality: relationship.directionality,
    isCanonical: relationship.isCanonical,
    source: null,
    sourceLabel: relationship.sourceLabel ?? "",
    target: null,
    targetLabel: relationship.targetLabel ?? "",
    type: relationship.type,
  };
}

export function resolveRelationshipDirectionality({
  directionality,
  type,
}: {
  directionality: RelationshipDirectionality;
  type: Nullable<RelationshipType>;
}): RelationshipDirectionality {
  if (type === null || !isCatalogRelationshipType(type)) return directionality;
  return getRelationshipTypeDirectionality(type);
}

export function toRelationshipBookStateChange({
  relationship,
  values,
}: {
  relationship: CharacterRelationshipDetailsView;
  values: RelationshipFormValues;
}): Nullable<RelationshipBookStateChange> {
  if (values.bookId === null) return null;
  const input = toRelationshipBookStateInput(values.bookState);
  const stored = toRelationshipBookStateInput(
    relationshipBookStateDefaults(
      findRelationshipBookState({ bookId: values.bookId, relationship }),
    ),
  );
  return JSON.stringify(input) === JSON.stringify(stored) ? null : { bookId: values.bookId, input };
}

export function toRelationshipBookStateInput(
  state: RelationshipBookStateFormInput,
): UpsertRelationshipBookState {
  return UpsertRelationshipBookStateSchema.parse({
    description: emptyToNull(state.description),
    endedAudioSeconds: parseAudioPosition(state.endedAudio),
    endedChapter: emptyToNull(state.endedChapter),
    endedPage: state.endedPage,
    hideRelationshipAsSpoiler: state.hideRelationshipAsSpoiler,
    introducedAudioSeconds: parseAudioPosition(state.introducedAudio),
    introducedChapter: emptyToNull(state.introducedChapter),
    introducedPage: state.introducedPage,
    isDescriptionSpoiler: state.isDescriptionSpoiler,
    isTypeSpoiler: state.isTypeSpoiler,
    status: state.status,
  });
}

export function toRelationshipEdgeSignature({
  category,
  customType,
  sourceCharacterId,
  type,
}: RelationshipEdgeSignatureSource): string {
  return JSON.stringify([sourceCharacterId, category, type, customType.trim()]);
}

export function toUpdateRelationshipInput({
  confirmWarnings,
  relationship,
  roles,
  values,
}: {
  confirmWarnings: boolean;
  relationship: CharacterRelationshipDetailsView;
  roles: RelationshipEditRoles;
  values: RelationshipFormValues;
}): Nullable<UpdateCharacterRelationship> {
  const changes = toEdgeChanges({ relationship, roles, values });
  if (Object.keys(changes).length === 0) return null;
  return UpdateCharacterRelationshipSchema.parse({ ...changes, confirmWarnings });
}

function toAudioText(seconds: Nullable<number>): string {
  return seconds === null ? "" : formatAudioPosition(seconds);
}

function toEdgeChanges({ relationship, roles, values }: RelationshipEdgeComparison) {
  const customType = values.type === "custom" ? values.customType : null;
  const labels = toLabelChanges({ relationship, roles, values });
  const isSourceSent =
    roles.sourceCharacterId !== relationship.sourceCharacterId || Object.keys(labels).length > 0;
  const isTypeChanged =
    values.category !== relationship.category ||
    values.type !== relationship.type ||
    customType !== relationship.customType;
  return {
    ...(isTypeChanged ? { category: values.category, customType, type: values.type } : {}),
    ...(values.isCanonical === relationship.isCanonical ? {} : { isCanonical: values.isCanonical }),
    ...(isSourceSent ? { sourceCharacterId: roles.sourceCharacterId } : {}),
    ...labels,
  };
}

function toLabelChanges({
  relationship,
  roles,
  values,
}: RelationshipEdgeComparison): Pick<UpdateCharacterRelationship, "sourceLabel" | "targetLabel"> {
  const [sourceLabel, targetLabel] = toSourceFirst({
    isSourceFirst: roles.sourceCharacterId === roles.firstLabelCharacterId,
    labels: [emptyToNull(values.sourceLabel), emptyToNull(values.targetLabel)],
  });
  const [storedSourceLabel, storedTargetLabel] = toSourceFirst({
    isSourceFirst: roles.sourceCharacterId === relationship.sourceCharacterId,
    labels: [relationship.sourceLabel, relationship.targetLabel],
  });
  return {
    ...(sourceLabel === storedSourceLabel ? {} : { sourceLabel }),
    ...(targetLabel === storedTargetLabel ? {} : { targetLabel }),
  };
}

function toSourceFirst({
  isSourceFirst,
  labels: [first, second],
}: {
  isSourceFirst: boolean;
  labels: RelationshipLabelPair;
}): RelationshipLabelPair {
  return isSourceFirst ? [first, second] : [second, first];
}
