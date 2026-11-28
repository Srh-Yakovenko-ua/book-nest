"use client";

import {
  type RelationshipCategory,
  RelationshipCategorySchema,
  type RelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Multiselect } from "@/components/ui/multiselect";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import {
  countGraphWorkspaceFilters,
  toAllowedGraphWorkspaceTypes,
} from "../../model/workspace/graph-workspace-params";

type GraphWorkspaceFiltersProps = {
  categories: RelationshipCategory[];
  onChange: (filters: { categories: RelationshipCategory[]; types: RelationshipType[] }) => void;
  onReset: () => void;
  triggerId: string;
  types: RelationshipType[];
};

export function GraphWorkspaceFilters({
  categories,
  onChange,
  onReset,
  triggerId,
  types,
}: GraphWorkspaceFiltersProps) {
  const t = useTranslations("relationships.workspace.filters");
  const tControls = useTranslations("relationships.graph.controls");
  const labels = useRelationshipLabels();
  const ids = { categories: useId(), types: useId() };
  const count = countGraphWorkspaceFilters({ categories, types });
  const allowedTypes = toAllowedGraphWorkspaceTypes(categories);
  const typeOptions = RelationshipTypeSchema.options.filter(
    (type) => allowedTypes === null || allowedTypes.has(type),
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button id={triggerId} type="button" variant="outline">
          <UiIcon name="filter" size={16} />
          {count === 0 ? t("trigger") : t("triggerCount", { count })}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-80 max-w-full flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium" id={ids.categories}>
            {t("categories")}
          </span>
          <div
            aria-labelledby={ids.categories}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            role="group"
          >
            {RelationshipCategorySchema.options.map((category) => {
              const checkboxId = `${ids.categories}-${category}`;
              return (
                <div className="flex min-w-0 items-center gap-2" key={category}>
                  <Checkbox
                    checked={categories.includes(category)}
                    className="cursor-pointer"
                    id={checkboxId}
                    onCheckedChange={(checked) =>
                      onChange({
                        categories: RelationshipCategorySchema.options.filter((option) =>
                          option === category ? checked === true : categories.includes(option),
                        ),
                        types,
                      })
                    }
                  />
                  <Label className="min-w-0 cursor-pointer font-normal" htmlFor={checkboxId}>
                    {labels.category(category)}
                  </Label>
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium" id={ids.types}>
            {t("types")}
          </span>
          <Multiselect
            aria-labelledby={ids.types}
            emptyText={tControls("types.empty")}
            onValueChange={(next) =>
              onChange({
                categories,
                types: RelationshipTypeSchema.options.filter((type) => next.includes(type)),
              })
            }
            options={typeOptions.map((type) => ({ label: labels.type(type), value: type }))}
            placeholder={tControls("types.placeholder")}
            searchPlaceholder={tControls("types.search")}
            value={types}
          />
        </div>
        <Button disabled={count === 0} onClick={onReset} type="button" variant="ghost">
          {t("reset")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
