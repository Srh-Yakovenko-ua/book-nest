"use client";

import type { CatalogRelationshipType } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RelationshipTypeOption } from "./relationship-type-options";

import { RELATIONSHIP_KIN, toRelationshipKinRole } from "./relationship-kin-role";
import { toRelationshipTypeOptionMembers } from "./relationship-type-options";
import { useRelationshipLabels } from "./use-relationship-labels";

export function useRelationshipTypeOptionText() {
  const t = useTranslations("relationships.editor.type");
  const tKin = useTranslations("relationships.kinRoles");
  const labels = useRelationshipLabels();

  function kinRoleVariants(type: CatalogRelationshipType): string[] {
    const kinRole = toRelationshipKinRole(type);
    if (kinRole === null) return [];
    return RELATIONSHIP_KIN.genders.map((gender) => tKin(kinRole, { gender }));
  }

  return {
    label: (option: RelationshipTypeOption): string =>
      option.kind === "pair"
        ? t("pair", { roleA: labels.type(option.type), roleB: labels.type(option.inverse) })
        : labels.type(option.type),
    searchTerms: (option: RelationshipTypeOption): string[] =>
      toRelationshipTypeOptionMembers(option).flatMap((type) => [
        labels.type(type),
        ...kinRoleVariants(type),
      ]),
  };
}
