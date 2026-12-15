"use client";

import type { Nullable } from "@app/shared";

import {
  RELATIONSHIP_CATEGORY_TYPES,
  RelationshipCategorySchema,
  RelationshipTypeSchema,
} from "@app/shared";
import { useTranslations } from "next-intl";

import { ChipGroup } from "@/components/ui/chip-group";
import { Multiselect } from "@/components/ui/multiselect";

import type {
  RelationshipAdvancedFilters,
  RelationshipCanonicalFilter,
} from "../model/relationship-list-query";

import { useRelationshipLabels } from "../model/use-relationship-labels";

const RELATIONSHIP_FILTERS = {
  canonicalChoices: [
    { filter: null, key: "any" },
    { filter: "true", key: "canonical" },
    { filter: "false", key: "nonCanonical" },
  ],
} as const satisfies {
  canonicalChoices: readonly { filter: Nullable<RelationshipCanonicalFilter>; key: string }[];
};

type RelationshipFilterFieldProps = {
  draft: RelationshipAdvancedFilters;
  onChange: (patch: Partial<RelationshipAdvancedFilters>) => void;
};

type RelationshipTypeFieldProps = RelationshipFilterFieldProps & {
  labelledBy: string;
};

export function RelationshipCanonicalField({ draft, onChange }: RelationshipFilterFieldProps) {
  const t = useTranslations("relationships.filters.canonical");
  const selected =
    RELATIONSHIP_FILTERS.canonicalChoices.find((choice) => choice.filter === draft.relCanon) ??
    RELATIONSHIP_FILTERS.canonicalChoices[0];

  return (
    <ChipGroup
      label={t("label")}
      mode="single"
      onValueChange={(next) => {
        const choice = RELATIONSHIP_FILTERS.canonicalChoices.find((option) => option.key === next);
        if (choice !== undefined) onChange({ relCanon: choice.filter });
      }}
      options={RELATIONSHIP_FILTERS.canonicalChoices.map((choice) => ({
        label: t(choice.key),
        value: choice.key,
      }))}
      size="sm"
      value={selected.key}
    />
  );
}

export function RelationshipTypeField({ draft, labelledBy, onChange }: RelationshipTypeFieldProps) {
  const t = useTranslations("relationships.filters.types");
  const labels = useRelationshipLabels();
  const options = RelationshipCategorySchema.options.flatMap((category) =>
    RELATIONSHIP_CATEGORY_TYPES[category].map((type) => ({
      group: labels.category(category),
      label: labels.type(type),
      value: type,
    })),
  );

  return (
    <Multiselect
      aria-labelledby={labelledBy}
      emptyText={t("empty")}
      onValueChange={(next) =>
        onChange({
          relType: RelationshipTypeSchema.options.filter((type) => next.includes(type)),
        })
      }
      options={options}
      placeholder={t("placeholder")}
      searchPlaceholder={t("search")}
      value={draft.relType}
    />
  );
}
