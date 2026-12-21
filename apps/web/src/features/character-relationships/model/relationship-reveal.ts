import type {
  CharacterRelationshipListItemView,
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeBookStateView,
} from "@app/shared";

import type { CharacterRelationshipsControllerGetByIdParams } from "@/shared/api/generated/model";

export type RelationshipReveal = {
  descriptionBookStateId: Nullable<string>;
  isTypeRevealed: boolean;
};

export type RelationshipRevealControl =
  `description:${RelationshipRevealAction}:${string}` | `type:${RelationshipRevealAction}`;

type RelationshipRevealAction = "hide" | "show";

type RelationshipRevealParams = Pick<
  CharacterRelationshipsControllerGetByIdParams,
  "revealDescriptionBookStateId" | "revealType"
>;

export const RELATIONSHIP_REVEAL = {
  controlAttribute: "data-relationship-reveal",
  none: { descriptionBookStateId: null, isTypeRevealed: false },
  type: { descriptionBookStateId: null, isTypeRevealed: true },
} as const satisfies {
  controlAttribute: string;
  none: RelationshipReveal;
  type: RelationshipReveal;
};

export function hasRelationshipHiddenValues(
  details: CharacterRelationshipSafeDetailsView,
): boolean {
  return (
    details.relationship.typeHidden ||
    details.effectiveState?.descriptionHidden === true ||
    details.history.some((state) => state.descriptionHidden)
  );
}

export function hasRelationshipItemHiddenValues(item: CharacterRelationshipListItemView): boolean {
  return (
    item.relationship.typeHidden ||
    item.effectiveState?.descriptionHidden === true ||
    item.bookSummaries.some((summary) => summary.descriptionHidden)
  );
}

export function hasRelationshipReveal(reveal: RelationshipReveal): boolean {
  return reveal.isTypeRevealed || reveal.descriptionBookStateId !== null;
}

export function mergeRelationshipReveal({
  base,
  description,
  type,
}: {
  base: CharacterRelationshipSafeDetailsView;
  description: Nullable<{ bookStateId: string; details: CharacterRelationshipSafeDetailsView }>;
  type: Nullable<CharacterRelationshipSafeDetailsView>;
}): CharacterRelationshipSafeDetailsView {
  const revealedState = description === null ? undefined : findRevealedDescription(description);
  const withDescription = (state: SafeBookStateView): SafeBookStateView =>
    revealedState === undefined || revealedState.id !== state.id
      ? state
      : { ...state, description: revealedState.description, descriptionHidden: false };
  return {
    effectiveState: base.effectiveState === null ? null : withDescription(base.effectiveState),
    history: base.history.map(withDescription),
    relationship: type?.relationship ?? base.relationship,
  };
}

export function toDescriptionReveal(bookStateId: Nullable<string>): RelationshipReveal {
  return { descriptionBookStateId: bookStateId, isTypeRevealed: false };
}

export function toRelationshipRevealControl({
  action,
  stateId,
}: {
  action: RelationshipRevealAction;
  stateId?: string;
}): RelationshipRevealControl {
  return stateId === undefined ? `type:${action}` : `description:${action}:${stateId}`;
}

export function toRelationshipRevealParams(reveal: RelationshipReveal): RelationshipRevealParams {
  return {
    ...(reveal.isTypeRevealed ? { revealType: "true" } : {}),
    ...(reveal.descriptionBookStateId === null
      ? {}
      : { revealDescriptionBookStateId: reveal.descriptionBookStateId }),
  };
}

function findRevealedDescription({
  bookStateId,
  details,
}: {
  bookStateId: string;
  details: CharacterRelationshipSafeDetailsView;
}): SafeBookStateView | undefined {
  const states =
    details.effectiveState === null
      ? details.history
      : [details.effectiveState, ...details.history];
  return states.find((state) => state.id === bookStateId && !state.descriptionHidden);
}
