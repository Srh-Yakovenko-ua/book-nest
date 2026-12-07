"use client";

import type { CatalogRelationshipType, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RelationshipTypeOption } from "./relationship-type-options";

import { RELATIONSHIP_KIN, toRelationshipKinRole } from "./relationship-kin-role";
import { toRelationshipTypeOptionMembers } from "./relationship-type-options";
import { useRelationshipLabels } from "./use-relationship-labels";

const CATALOG_LABEL_TYPES = [
  "adoptive_parent_of",
  "ancestor_of",
  "biological_parent_of",
  "guardian_of",
  "half_sibling_of",
  "spouse_of",
  "step_parent_of",
] as const satisfies readonly CatalogRelationshipType[];

type CatalogLabelType = (typeof CATALOG_LABEL_TYPES)[number];

export function useRelationshipTypeOptionText() {
  const t = useTranslations("relationships.editor.type");
  const tKin = useTranslations("relationships.kinRoles");
  const labels = useRelationshipLabels();

  function kinRoleVariants(type: CatalogRelationshipType): string[] {
    const kinRole = toRelationshipKinRole(type);
    if (kinRole === null) return [];
    return RELATIONSHIP_KIN.genders.map((gender) => tKin(kinRole, { gender }));
  }

  function catalogLabel({ type }: RelationshipTypeOption): Nullable<string> {
    return hasCatalogLabel(type) ? t(`catalogLabels.${type}`) : null;
  }

  function memberLabel(option: RelationshipTypeOption): string {
    return option.kind === "pair"
      ? t("pair", { roleA: labels.type(option.type), roleB: labels.type(option.inverse) })
      : labels.type(option.type);
  }

  return {
    label: (option: RelationshipTypeOption): string => catalogLabel(option) ?? memberLabel(option),
    searchTerms: (option: RelationshipTypeOption): string[] => {
      const memberTerms = toRelationshipTypeOptionMembers(option).flatMap((type) => [
        labels.type(type),
        ...kinRoleVariants(type),
      ]);
      const shortLabel = catalogLabel(option);
      return shortLabel === null ? memberTerms : [...memberTerms, shortLabel];
    },
  };
}

function hasCatalogLabel(type: CatalogRelationshipType): type is CatalogLabelType {
  return CATALOG_LABEL_TYPES.some((labelled) => labelled === type);
}
