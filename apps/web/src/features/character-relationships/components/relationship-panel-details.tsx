"use client";

import type {
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeBookStateView,
} from "@app/shared";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import { toVisibleRelationshipStatus } from "../model/relationship-status-visibility";
import { RelationshipPanelCurrentState } from "./relationship-panel-current-state";
import { RelationshipPanelHistory } from "./relationship-panel-history";
import { RelationshipPanelSummary } from "./relationship-panel-summary";

type RelationshipPanelDetailsProps = {
  canRevealDescription: boolean;
  details: CharacterRelationshipSafeDetailsView;
  historyStates: readonly SafeBookStateView[];
  isTypeRevealPending: boolean;
  onRevealDescription: (state: SafeBookStateView) => void;
  onRevealType: () => void;
  participants?: RelationshipPanelParticipants;
  revealPendingStateId: Nullable<string>;
};

export function RelationshipPanelDetails({
  canRevealDescription,
  details,
  historyStates,
  isTypeRevealPending,
  onRevealDescription,
  onRevealType,
  participants,
  revealPendingStateId,
}: RelationshipPanelDetailsProps) {
  const { relationship } = details;
  const currentState = toCurrentState(details);

  return (
    <>
      <RelationshipPanelSummary
        isRevealPending={isTypeRevealPending}
        onReveal={onRevealType}
        participants={participants}
        relationship={relationship}
      />
      {currentState === null ? null : <RelationshipPanelCurrentState state={currentState} />}
      <RelationshipPanelHistory
        canRevealDescription={canRevealDescription}
        currentState={currentState}
        onRevealDescription={onRevealDescription}
        relationship={relationship}
        revealPendingStateId={revealPendingStateId}
        states={historyStates}
      />
    </>
  );
}

function toCurrentState({
  effectiveState,
  relationship,
}: CharacterRelationshipSafeDetailsView): Nullable<RelationshipPanelShownState> {
  if (effectiveState === null) return null;
  const status = toVisibleRelationshipStatus({
    status: effectiveState.status,
    type: relationship.type,
    typeHidden: relationship.typeHidden,
  });
  if (status === null && effectiveState.intensity === null) return null;
  return { intensity: effectiveState.intensity, status };
}
