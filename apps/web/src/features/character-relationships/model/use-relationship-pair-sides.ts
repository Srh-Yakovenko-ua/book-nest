"use client";

import type {
  CharacterGender,
  CharacterGraphEdgeView,
  Nullable,
  SafeRelationshipEdgeView,
} from "@app/shared";

import { useLocale } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipEdgeRole,
  RelationshipEdgeSideRole,
  RelationshipPairEdge,
  RelationshipRoleEdge,
} from "./relationship-pair-presentation";
import type {
  RelationshipPairLabel,
  RelationshipPairParticipant,
} from "./use-relationship-pair-label";

import {
  toRelationshipEdgeSideRoles,
  toRelationshipRoleEdge,
} from "./relationship-pair-presentation";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";
import { useRelationshipRoleLabel } from "./use-relationship-role-label";

export type RelationshipPairSide = {
  note: Nullable<string>;
  participantId: string;
  role: Nullable<string>;
};

export type RelationshipPairSides = readonly [RelationshipPairSide, RelationshipPairSide];

type RelationshipPairSidesInput = {
  edge: CharacterGraphEdgeView | SafeRelationshipEdgeView;
  first: RelationshipPairParticipant;
  second: RelationshipPairParticipant;
};

type RelationshipSideRolesInput = {
  edge: RelationshipRoleEdge;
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
    label,
    participant,
    roleEdge,
  }: {
    label: RelationshipPairLabel;
    participant: RelationshipPairParticipant;
    roleEdge: RelationshipRoleEdge;
  }): RelationshipPairSide {
    if (label.tone === "masked") return { note: null, participantId: participant.id, role: null };
    const role =
      label.roles.find((candidate) => candidate.participantId === participant.id)?.label ?? null;
    const note = toSideNote({
      duplicates: [role, label.title, toTypeRole({ label, pairEdge: roleEdge, participant })],
      text: toSideCustomLabel({ edge: roleEdge, participantId: participant.id }),
    });
    return { note, participantId: participant.id, role };
  }

  return ({ edge, first, second }) => {
    const roleEdge = toRelationshipRoleEdge(edge);
    const label = toPairLabel({ edge: roleEdge, first, second });
    return [
      toSide({ label, participant: first, roleEdge }),
      toSide({ label, participant: second, roleEdge }),
    ];
  };
}

export function useRelationshipSideRoles(): (
  input: RelationshipSideRolesInput,
) => RelationshipPairSides {
  const locale = useLocale();
  const labels = useRelationshipLabels();
  const toRoleLabel = useRelationshipRoleLabel();

  function toRoleText({
    gender,
    role,
  }: {
    gender: Nullable<CharacterGender> | undefined;
    role: Nullable<RelationshipEdgeRole>;
  }): Nullable<string> {
    if (role === null) return null;
    switch (role.kind) {
      case "custom":
        return role.name ?? labels.type("custom").toLocaleLowerCase(locale);
      case "targetSide":
        return toRoleLabel(role).label.toLocaleLowerCase(locale);
      case "type":
        return toRoleLabel({ ...role, gender }).label.toLocaleLowerCase(locale);
      default:
        return assertNever(role);
    }
  }

  return ({ edge, first, second }) => {
    const isMasked = edge.typeHidden || edge.type === null;

    function toSide({ participantId, role }: RelationshipEdgeSideRole): RelationshipPairSide {
      const gender = participantId === first.id ? first.gender : second.gender;
      const roleText = toRoleText({ gender, role });
      const note = isMasked
        ? null
        : toSideNote({
            duplicates: [roleText],
            text: toSideCustomLabel({ edge, participantId }),
          });
      return { note, participantId, role: roleText };
    }

    const [firstSide, secondSide] = toRelationshipEdgeSideRoles({ edge, firstId: first.id });
    return [toSide(firstSide), toSide(secondSide)];
  };
}

function toSideCustomLabel({
  edge,
  participantId,
}: {
  edge: RelationshipRoleEdge;
  participantId: string;
}): Nullable<string> {
  if (participantId === edge.sourceId) return edge.sourceLabel;
  if (participantId === edge.targetId) return edge.targetLabel;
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
