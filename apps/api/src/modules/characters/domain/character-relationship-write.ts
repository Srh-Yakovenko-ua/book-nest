import type {
  InitialRelationshipBookState,
  Nullable,
  RelationshipCategory,
  RelationshipDirectionality,
  RelationshipIdentity,
  RelationshipType,
  UpdateCharacterRelationship,
  UpsertRelationshipBookState,
} from "@app/shared";

import {
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  CHARACTER_RELATIONSHIP_ROLE_SUGGESTION_LIMITS,
  collapseSpaces,
  getRelationshipTypeCategory,
  getRelationshipTypeDirectionality,
  normalizeName,
  RelationshipCategorySchema,
  RelationshipDirectionalitySchema,
  RelationshipTypeSchema,
} from "@app/shared";

import type { CanonicalEndpoints } from "./character-relationship-graph.js";

import { BadRequestError } from "../../../core/exceptions/errors.js";
import { emptyToNull } from "./character-fields.js";

export type EditedEndpoints = {
  requested: CanonicalEndpoints;
  stored: CanonicalEndpoints;
};

export type PatchedRoleLabel = {
  label: string;
  normalizedLabel: string;
};

export type UpdateBookStateData = {
  description: Nullable<string>;
  endedAudioSeconds: Nullable<number>;
  endedChapter: Nullable<string>;
  endedPage: Nullable<number>;
  hideRelationshipAsSpoiler: boolean;
  introducedAudioSeconds: Nullable<number>;
  introducedChapter: Nullable<string>;
  introducedPage: Nullable<number>;
  isDescriptionSpoiler: boolean;
  isTypeSpoiler: boolean;
  status: string;
};

export type UpdateRelationshipData = {
  category?: string;
  customType?: Nullable<string>;
  directionality?: string;
  isCanonical?: boolean;
  sourceCharacterId?: string;
  sourceLabel?: Nullable<string>;
  targetCharacterId?: string;
  targetLabel?: Nullable<string>;
  type?: string;
};

export function assertRoleSwapHasMeaning({
  directionality,
  existing,
  identityChanged,
  input,
}: {
  directionality: RelationshipDirectionality;
  existing: { sourceCharacterId: string };
  identityChanged: boolean;
  input: Pick<UpdateCharacterRelationship, "sourceCharacterId" | "sourceLabel" | "targetLabel">;
}): void {
  const asksForSwap =
    input.sourceCharacterId !== undefined && input.sourceCharacterId !== existing.sourceCharacterId;
  const ordersLabels = input.sourceLabel !== undefined || input.targetLabel !== undefined;
  if (asksForSwap && directionality === "symmetric" && !identityChanged && !ordersLabels) {
    throw new BadRequestError("A symmetric relationship has no direction to change", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
  }
}

export function buildBookStateData(
  input: InitialRelationshipBookState | UpsertRelationshipBookState,
): UpdateBookStateData {
  return {
    description: emptyToNull(input.description),
    endedAudioSeconds: input.endedAudioSeconds ?? null,
    endedChapter: emptyToNull(input.endedChapter),
    endedPage: input.endedPage ?? null,
    hideRelationshipAsSpoiler: input.hideRelationshipAsSpoiler,
    introducedAudioSeconds: input.introducedAudioSeconds ?? null,
    introducedChapter: emptyToNull(input.introducedChapter),
    introducedPage: input.introducedPage ?? null,
    isDescriptionSpoiler: input.isDescriptionSpoiler,
    isTypeSpoiler: input.isTypeSpoiler,
    status: input.status,
  };
}

export function buildEndpointPatch({
  canonical,
  existing,
  identityChanged,
  input,
}: {
  canonical: CanonicalEndpoints;
  existing: { sourceCharacterId: string };
  identityChanged: boolean;
  input: Pick<UpdateCharacterRelationship, "sourceCharacterId">;
}): Partial<CanonicalEndpoints> {
  const keepsStoredOrder = canonical.sourceCharacterId === existing.sourceCharacterId;
  if (identityChanged && !keepsStoredOrder) {
    return canonical;
  }
  if (input.sourceCharacterId === undefined) {
    return {};
  }
  const { sourceLabel, targetLabel } = keepsStoredOrder ? canonical : swapEndpoints(canonical);
  return { sourceLabel, targetLabel };
}

export function buildUpdateData({
  existing,
  input,
}: {
  existing: {
    category: string;
    customType: Nullable<string>;
    directionality: string;
    type: string;
  };
  input: UpdateCharacterRelationship;
}): {
  data: UpdateRelationshipData;
  effectiveCategory: RelationshipCategory;
  effectiveCustomType: Nullable<string>;
  effectiveDirectionality: RelationshipDirectionality;
  effectiveType: RelationshipType;
} {
  const storedType = RelationshipTypeSchema.parse(existing.type);
  const storedCategory = RelationshipCategorySchema.parse(existing.category);
  const effectiveType = input.type ?? storedType;
  const data: UpdateRelationshipData = {};

  if (input.type !== undefined) {
    data.type = input.type;
  }
  if (input.sourceLabel !== undefined) {
    data.sourceLabel = emptyToNull(input.sourceLabel);
  }
  if (input.targetLabel !== undefined) {
    data.targetLabel = emptyToNull(input.targetLabel);
  }
  if (input.isCanonical !== undefined) {
    data.isCanonical = input.isCanonical;
  }

  if (effectiveType === "custom") {
    const effectiveCategory = applyCustomUpdate({ data, input, storedCategory });
    return {
      data,
      effectiveCategory,
      effectiveCustomType:
        input.customType === undefined ? existing.customType : emptyToNull(input.customType),
      effectiveDirectionality: RelationshipDirectionalitySchema.parse(existing.directionality),
      effectiveType,
    };
  }

  const catalogCategory = getRelationshipTypeCategory(effectiveType);
  if (input.category !== undefined && input.category !== catalogCategory) {
    throw new BadRequestError("type does not belong to the given category", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
  }
  const catalogDirectionality = getRelationshipTypeDirectionality(effectiveType);
  data.directionality = catalogDirectionality;
  if (input.type !== undefined || input.category !== undefined) {
    data.category = catalogCategory;
  }
  if (input.type !== undefined) {
    data.customType = null;
  }
  return {
    data,
    effectiveCategory: catalogCategory,
    effectiveCustomType: null,
    effectiveDirectionality: catalogDirectionality,
    effectiveType,
  };
}

export function dedupeBookStates(
  states: InitialRelationshipBookState[],
): InitialRelationshipBookState[] {
  const seen = new Set<string>();
  return states.filter((state) => {
    if (seen.has(state.bookId)) {
      return false;
    }
    seen.add(state.bookId);
    return true;
  });
}

export function hasRelationshipIdentityChanged({
  next,
  stored,
}: {
  next: RelationshipIdentity;
  stored: {
    customType: Nullable<string>;
    directionality: string;
    sourceCharacterId: string;
    targetCharacterId: string;
    type: string;
  };
}): boolean {
  const storedNormalizedCustomType =
    stored.customType === null ? null : normalizeName(stored.customType);
  const edgeKindChanged =
    next.type !== stored.type ||
    next.directionality !== stored.directionality ||
    next.normalizedCustomType !== storedNormalizedCustomType;
  if (edgeKindChanged) {
    return true;
  }
  const keepsEndpointOrder =
    next.sourceCharacterId === stored.sourceCharacterId &&
    next.targetCharacterId === stored.targetCharacterId;
  const swapsEndpointOrder =
    next.sourceCharacterId === stored.targetCharacterId &&
    next.targetCharacterId === stored.sourceCharacterId;
  if (next.directionality === "directed") {
    return !keepsEndpointOrder;
  }
  return !keepsEndpointOrder && !swapsEndpointOrder;
}

export function resolveDirectionality({
  directionality,
  type,
}: {
  directionality: RelationshipDirectionality;
  type: RelationshipType;
}): RelationshipDirectionality {
  if (type === "custom") {
    return directionality;
  }
  const expected = getRelationshipTypeDirectionality(type);
  if (directionality !== expected) {
    throw new BadRequestError("directionality does not match the relationship type", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.directionMismatch,
    });
  }
  return expected;
}

export function resolveEditedEndpoints({
  existing,
  input,
}: {
  existing: CanonicalEndpoints;
  input: Pick<UpdateCharacterRelationship, "sourceCharacterId" | "sourceLabel" | "targetLabel">;
}): EditedEndpoints {
  const sourceCharacterId = input.sourceCharacterId ?? existing.sourceCharacterId;
  const isParticipant =
    sourceCharacterId === existing.sourceCharacterId ||
    sourceCharacterId === existing.targetCharacterId;
  if (!isParticipant) {
    throw new BadRequestError("sourceCharacterId must be a participant of the relationship", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
  }
  const stored: CanonicalEndpoints =
    sourceCharacterId === existing.sourceCharacterId
      ? {
          sourceCharacterId: existing.sourceCharacterId,
          sourceLabel: existing.sourceLabel,
          targetCharacterId: existing.targetCharacterId,
          targetLabel: existing.targetLabel,
        }
      : swapEndpoints(existing);
  return {
    requested: {
      ...stored,
      sourceLabel:
        input.sourceLabel === undefined ? stored.sourceLabel : emptyToNull(input.sourceLabel),
      targetLabel:
        input.targetLabel === undefined ? stored.targetLabel : emptyToNull(input.targetLabel),
    },
    stored,
  };
}

export function resolvePatchedCustomType({
  effectiveCustomType,
  effectiveType,
  existing,
  input,
}: {
  effectiveCustomType: Nullable<string>;
  effectiveType: RelationshipType;
  existing: { customType: Nullable<string>; type: string };
  input: UpdateCharacterRelationship;
}): Nullable<string> {
  if (effectiveType !== "custom" || effectiveCustomType === null) {
    return null;
  }
  const switchedToCustom = existing.type !== "custom";
  const renamed = input.customType !== undefined && effectiveCustomType !== existing.customType;
  return switchedToCustom || renamed ? effectiveCustomType : null;
}

export function resolvePatchedRoleLabels({
  existing,
  input,
}: {
  existing: { sourceLabel: Nullable<string>; targetLabel: Nullable<string> };
  input: Pick<UpdateCharacterRelationship, "sourceLabel" | "targetLabel">;
}): PatchedRoleLabel[] {
  const patchedLabels = [
    resolvePatchedRoleLabel({ sent: input.sourceLabel, stored: existing.sourceLabel }),
    resolvePatchedRoleLabel({ sent: input.targetLabel, stored: existing.targetLabel }),
  ].filter((patched) => patched !== null);
  return patchedLabels
    .filter(
      (patched, index) =>
        patchedLabels.findIndex(
          (candidate) => candidate.normalizedLabel === patched.normalizedLabel,
        ) === index,
    )
    .sort((left, right) => left.normalizedLabel.localeCompare(right.normalizedLabel));
}

function applyCustomUpdate({
  data,
  input,
  storedCategory,
}: {
  data: UpdateRelationshipData;
  input: UpdateCharacterRelationship;
  storedCategory: RelationshipCategory;
}): RelationshipCategory {
  if (input.category !== undefined && input.category !== "custom") {
    throw new BadRequestError("category must be custom when type is custom", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
  }
  if (input.type !== undefined || input.category !== undefined) {
    data.category = "custom";
  }
  if (input.customType !== undefined) {
    const customType = emptyToNull(input.customType);
    if (customType === null) {
      throw new BadRequestError("customType is required when type is custom", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
      });
    }
    data.customType = customType;
  } else if (input.type === "custom" && storedCategory !== "custom") {
    throw new BadRequestError("customType is required when type is custom", {
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
  }
  return "custom";
}

function resolvePatchedRoleLabel({
  sent,
  stored,
}: {
  sent: Nullable<string> | undefined;
  stored: Nullable<string>;
}): Nullable<PatchedRoleLabel> {
  if (sent === undefined || sent === null) {
    return null;
  }
  const label = collapseSpaces(sent);
  if (label.length === 0 || label.length > CHARACTER_RELATIONSHIP_ROLE_SUGGESTION_LIMITS.labelMax) {
    return null;
  }
  if (label === collapseSpaces(stored ?? "")) {
    return null;
  }
  return { label, normalizedLabel: normalizeName(label) };
}

function swapEndpoints(endpoints: CanonicalEndpoints): CanonicalEndpoints {
  return {
    sourceCharacterId: endpoints.targetCharacterId,
    sourceLabel: endpoints.targetLabel,
    targetCharacterId: endpoints.sourceCharacterId,
    targetLabel: endpoints.sourceLabel,
  };
}
