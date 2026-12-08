"use client";

import type { Nullable, SafeRelationshipEdgeView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import type { RelationshipEdgeRole } from "./relationship-pair-presentation";

import {
  isHintedRelationshipKinRole,
  toRelationshipKinGender,
  toRelationshipKinRole,
} from "./relationship-kin-role";
import {
  orderRelationshipParticipants,
  toRelationshipEdgeSideRoles,
  toRelationshipRoleEdge,
} from "./relationship-pair-presentation";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipSideRoles } from "./use-relationship-pair-sides";

type RelationshipCounterpartRoleInput = {
  focusCharacterId: string;
  relationship: SafeRelationshipEdgeView;
};

export function useRelationshipCounterpartRole(): (
  input: RelationshipCounterpartRoleInput,
) => Nullable<string> {
  const t = useTranslations("relationships.groups");
  const locale = useLocale();
  const labels = useRelationshipLabels();
  const toSideRoles = useRelationshipSideRoles();

  return ({ focusCharacterId, relationship }) => {
    if (relationship.typeHidden) return null;
    const [counterpart, focus] = orderRelationshipParticipants({
      focusCharacterId,
      source: relationship.source,
      target: relationship.target,
    });
    const roleEdge = toRelationshipRoleEdge(relationship);
    const [counterpartSide] = toRelationshipEdgeSideRoles({
      edge: roleEdge,
      firstId: counterpart.id,
    });
    if (isHintedKinRole(counterpartSide.role)) {
      return t("halfSiblingRole", { gender: toRelationshipKinGender(counterpart.gender) });
    }
    const sides = toSideRoles({ edge: roleEdge, first: counterpart, second: focus });
    const role = sides.find((side) => side.participantId === counterpart.id)?.role ?? null;
    const text = role ?? labels.edgeType(relationship);
    return text === null ? null : toSentenceCase({ locale, text });
  };
}

function isHintedKinRole(role: Nullable<RelationshipEdgeRole>): boolean {
  if (role === null || role.kind !== "type") return false;
  const kinRole = toRelationshipKinRole(role.type);
  return kinRole !== null && isHintedRelationshipKinRole(kinRole);
}

function toSentenceCase({ locale, text }: { locale: string; text: string }): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
