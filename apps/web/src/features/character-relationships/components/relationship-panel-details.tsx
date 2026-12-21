"use client";

import type {
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeBookStateView,
} from "@app/shared";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import { toVisibleRelationshipStatus } from "../model/relationship-status-visibility";
import { RelationshipPanelHistory } from "./relationship-panel-history";
import { RelationshipPanelSummary } from "./relationship-panel-summary";

type RelationshipPanelDetailsProps = {
  canRevealDescription: boolean;
  details: CharacterRelationshipSafeDetailsView;
  historyStates: readonly SafeBookStateView[];
  isTypeRevealPending: boolean;
  onHideDescription?: () => void;
  onHideType?: () => void;
  onRevealDescription: (state: SafeBookStateView) => void;
  onRevealType: () => void;
  participants?: RelationshipPanelParticipants;
  revealedStateId?: Nullable<string>;
  revealPendingStateId: Nullable<string>;
  showSideRoles?: boolean;
  stateLabel: string;
};

export function RelationshipPanelDetails({
  canRevealDescription,
  details,
  historyStates,
  isTypeRevealPending,
  onHideDescription,
  onHideType,
  onRevealDescription,
  onRevealType,
  participants,
  revealedStateId,
  revealPendingStateId,
  showSideRoles,
  stateLabel,
}: RelationshipPanelDetailsProps) {
  const { relationship } = details;
  const currentState = toCurrentState(details);

  return (
    <>
      <RelationshipPanelSummary
        currentState={currentState}
        isRevealPending={isTypeRevealPending}
        onHide={onHideType}
        onReveal={onRevealType}
        participants={participants}
        relationship={relationship}
        showSideRoles={showSideRoles}
        stateLabel={stateLabel}
      />
      <RelationshipPanelHistory
        canRevealDescription={canRevealDescription}
        currentState={currentState}
        onHideDescription={onHideDescription}
        onRevealDescription={onRevealDescription}
        relationship={relationship}
        revealedStateId={revealedStateId}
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
  if (status === null) return null;
  return { status };
}
