"use client";

import type { CharacterGraphEdgeView, Nullable, SafeRelationshipEdgeView } from "@app/shared";

import type { RelationshipPairEdge } from "./relationship-pair-presentation";
import type {
  RelationshipPairLabel,
  RelationshipPairParticipant,
} from "./use-relationship-pair-label";

import { toRelationshipPairEdge } from "./relationship-pair-presentation";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";
import { useRelationshipRoleLabel } from "./use-relationship-role-label";

export type RelationshipPairSide = {
  note: Nullable<string>;
  participantId: string;
  role: Nullable<string>;
};

type RelationshipPairSides = readonly [RelationshipPairSide, RelationshipPairSide];

type RelationshipPairSidesInput = {
  edge: CharacterGraphEdgeView | SafeRelationshipEdgeView;
  first: RelationshipPairParticipant;
  second: RelationshipPairParticipant;
};

export function useRelationshipPairSides(): (
  input: RelationshipPairSidesInput,
) => RelationshipPairSides {
  const toPairLabel = useRelationshipPairLabel();
  const toRoleLabel = useRelationshipRoleLabel();

  function toTypeRole({
    label,
    pairEdge,
    participant,
  }: {
    label: RelationshipPairLabel;
    pairEdge: RelationshipPairEdge;
    participant: RelationshipPairParticipant;
  }): Nullable<string> {
    if (label.roles.length > 0 || pairEdge.type === null) return null;
    return toRoleLabel({ gender: participant.gender, kind: "type", type: pairEdge.type }).label;
  }

  function toSide({
    edge,
    label,
    pairEdge,
    participant,
  }: {
    edge: RelationshipPairSidesInput["edge"];
    label: RelationshipPairLabel;
    pairEdge: RelationshipPairEdge;
    participant: RelationshipPairParticipant;
  }): RelationshipPairSide {
    if (label.tone === "masked") return { note: null, participantId: participant.id, role: null };
    const role =
      label.roles.find((candidate) => candidate.participantId === participant.id)?.label ?? null;
    const note = toSideNote({
      duplicates: [role, label.title, toTypeRole({ label, pairEdge, participant })],
      text: toSideCustomLabel({ edge, pairEdge, participantId: participant.id }),
    });
    return { note, participantId: participant.id, role };
  }

  return ({ edge, first, second }) => {
    const pairEdge = toRelationshipPairEdge(edge);
    const label = toPairLabel({ edge: pairEdge, first, second });
    return [
      toSide({ edge, label, pairEdge, participant: first }),
      toSide({ edge, label, pairEdge, participant: second }),
    ];
  };
}

function toSideCustomLabel({
  edge,
  pairEdge,
  participantId,
}: {
  edge: RelationshipPairSidesInput["edge"];
  pairEdge: RelationshipPairEdge;
  participantId: string;
}): Nullable<string> {
  if (participantId === pairEdge.sourceId) return edge.sourceLabel;
  if (participantId === pairEdge.targetId) return edge.targetLabel;
  return null;
}

function toSideNote({
  duplicates,
  text,
}: {
  duplicates: readonly Nullable<string>[];
  text: Nullable<string>;
}): Nullable<string> {
  const note = text?.trim() ?? "";
  if (note === "") return null;
  const comparable = note.toLocaleLowerCase();
  const isDuplicate = duplicates.some(
    (duplicate) => duplicate !== null && duplicate.toLocaleLowerCase() === comparable,
  );
  return isDuplicate ? null : note;
}
