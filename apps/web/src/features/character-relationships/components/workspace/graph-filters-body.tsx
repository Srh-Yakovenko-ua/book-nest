"use client";

import { RelationshipCategorySchema, RelationshipTypeSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { Multiselect } from "@/components/ui/multiselect";

import type { GraphRelationshipFilterValues } from "../../model/workspace/graph-workspace-params";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import {
  normalizeGraphWorkspaceFilters,
  toAllowedGraphWorkspaceTypes,
} from "../../model/workspace/graph-workspace-params";

type GraphFiltersBodyProps = GraphRelationshipFilterValues & {
  onChange: (filters: GraphRelationshipFilterValues) => void;
  typesHint: string;
};

export function GraphFiltersBody({
  categories,
  onChange,
  types,
  typesHint,
}: GraphFiltersBodyProps) {
  const t = useTranslations("relationships.workspace.filters.panel");
  const tControls = useTranslations("relationships.graph.controls");
  const labels = useRelationshipLabels();
  const fieldId = useId();
  const ids = {
    categories: `${fieldId}-categories`,
    types: `${fieldId}-types`,
    typesHint: `${fieldId}-types-hint`,
  };
  const allowedTypes = toAllowedGraphWorkspaceTypes(categories);
  const categoryOptions = RelationshipCategorySchema.options.map((category) => ({
    label: labels.category(category),
    value: category,
  }));
  const typeOptions = RelationshipTypeSchema.options.flatMap((type) =>
    allowedTypes === null || allowedTypes.has(type)
      ? [{ label: labels.type(type), value: type }]
      : [],
  );

  return (
    <>
      <FilterSection title={t("categories")} titleId={ids.categories}>
        <Multiselect
          aria-labelledby={ids.categories}
          emptyText={tControls("categories.empty")}
          onValueChange={(next) =>
            onChange(
              normalizeGraphWorkspaceFilters({
                categories: RelationshipCategorySchema.options.filter((category) =>
                  next.includes(category),
                ),
                types,
              }),
            )
          }
          options={categoryOptions}
          placeholder={tControls("categories.placeholder")}
          searchPlaceholder={tControls("categories.search")}
          value={categories}
        />
      </FilterSection>
      <FilterSection
        description={typesHint}
        descriptionId={ids.typesHint}
        title={t("types")}
        titleId={ids.types}
      >
        <Multiselect
          aria-describedby={ids.typesHint}
          aria-labelledby={ids.types}
          emptyText={tControls("types.empty")}
          onValueChange={(next) =>
            onChange({
              categories,
              types: RelationshipTypeSchema.options.filter((type) => next.includes(type)),
            })
          }
          options={typeOptions}
          placeholder={tControls("types.placeholder")}
          searchPlaceholder={tControls("types.search")}
          value={types}
        />
      </FilterSection>
    </>
  );
}
