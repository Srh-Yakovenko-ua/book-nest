"use client";

import {
  type RelationshipCategory,
  RelationshipCategorySchema,
  type RelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Multiselect } from "@/components/ui/multiselect";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import {
  normalizeGraphWorkspaceFilters,
  toAllowedGraphWorkspaceTypes,
} from "../../model/workspace/graph-workspace-params";

export type GraphFilters = {
  categories: RelationshipCategory[];
  types: RelationshipType[];
};

type GraphFiltersBodyProps = GraphFilters & {
  onChange: (filters: GraphFilters) => void;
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
  const ids = { categories: useId(), explanation: useId(), types: useId() };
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium" id={ids.categories}>
          {t("categories")}
        </h3>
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
      </div>
      <div
        aria-describedby={ids.explanation}
        aria-labelledby={ids.types}
        className="flex flex-col gap-3"
        role="group"
      >
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium" id={ids.types}>
            {t("types")}
          </h3>
          <p className="text-xs text-muted-foreground" id={ids.explanation}>
            {typesHint}
          </p>
        </div>
        <Multiselect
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
      </div>
    </div>
  );
}
