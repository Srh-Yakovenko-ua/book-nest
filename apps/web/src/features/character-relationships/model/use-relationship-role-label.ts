"use client";

import type { CharacterGender, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RelationshipSideRole } from "./relationship-side-role";

import {
  isHintedRelationshipKinRole,
  toRelationshipKinGender,
  toRelationshipKinRole,
} from "./relationship-kin-role";
import { useRelationshipLabels } from "./use-relationship-labels";

export type RelationshipRoleLabel = {
  hint: Nullable<string>;
  label: string;
};

export type RelationshipRoleLabelInput =
  | Exclude<RelationshipSideRole, { kind: "type" }>
  | (Extract<RelationshipSideRole, { kind: "type" }> & { gender?: Nullable<CharacterGender> });

export function useRelationshipRoleLabel(): (
  input: RelationshipRoleLabelInput,
) => RelationshipRoleLabel {
  const t = useTranslations("relationships.kinRoles");
  const tReverse = useTranslations("relationships.reverseTypes");
  const labels = useRelationshipLabels();

  return (input) => {
    if (input.kind === "targetSide") return { hint: null, label: tReverse(input.type) };
    const { gender, type } = input;
    const kinRole = toRelationshipKinRole(type);
    if (kinRole === null) return { hint: null, label: labels.type(type) };
    return {
      hint: isHintedRelationshipKinRole(kinRole) ? t("halfSiblingHint") : null,
      label: t(kinRole, { gender: toRelationshipKinGender(gender) }),
    };
  };
}

export function useSpokenRelationshipRoles(): (roles: readonly RelationshipRoleLabel[]) => string {
  const t = useTranslations("relationships.kinRoles");

  return (roles) =>
    roles
      .map(({ hint, label }) => (hint === null ? label : t("labelWithHint", { hint, label })))
      .join(t("listSeparator"));
}
