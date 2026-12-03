"use client";

import type { CharacterGender, Nullable, RelationshipType } from "@app/shared";

import { useTranslations } from "next-intl";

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

export type RelationshipRoleLabelInput = {
  gender?: Nullable<CharacterGender>;
  type: RelationshipType;
};

export function useRelationshipRoleLabel(): (
  input: RelationshipRoleLabelInput,
) => RelationshipRoleLabel {
  const t = useTranslations("relationships.kinRoles");
  const labels = useRelationshipLabels();

  return ({ gender, type }) => {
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
