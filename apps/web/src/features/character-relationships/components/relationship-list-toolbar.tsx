"use client";

import type { Nullable, RelationshipCategory, RelationshipCategoryCounts } from "@app/shared";
import type { ReactNode } from "react";

import { CHARACTER_RELATIONSHIP_LIST_LIMITS, RelationshipCategorySchema } from "@app/shared";
import { useTranslations } from "next-intl";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";

import type { RelationshipBookOption } from "../model/relationship-adapter";
import type { UseRelationshipListQueryResult } from "../model/use-relationship-list-query";

import {
  countRelationshipAdvancedFilters,
  toRelationshipAdvancedFilters,
} from "../model/relationship-list-query";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipFilters } from "./relationship-filters";
import { RelationshipSort } from "./relationship-sort";

const RELATIONSHIP_CATEGORY_ALL = "all";

type RelationshipCategoryChips = {
  allLabel: string;
  counts: Nullable<RelationshipCategoryCounts>;
  visibleCategories: readonly RelationshipCategory[];
};

type RelationshipListToolbarProps = {
  activeFilterCount?: number;
  bookOptions: Nullable<readonly RelationshipBookOption[]>;
  categoryChips?: RelationshipCategoryChips;
  footer?: ReactNode;
  onCreate?: () => void;
  query: UseRelationshipListQueryResult;
};

export function RelationshipListToolbar({
  activeFilterCount,
  bookOptions,
  categoryChips,
  footer,
  onCreate,
  query,
}: RelationshipListToolbarProps) {
  const t = useTranslations("relationships.toolbar");
  const labels = useRelationshipLabels();
  const { state } = query;
  const advancedFilters = toRelationshipAdvancedFilters(state);
  const isAllCategoriesSelected = categoryChips !== undefined && state.relCat.length === 0;

  function selectCategories(next: string[]) {
    if (next.includes(RELATIONSHIP_CATEGORY_ALL) && !isAllCategoriesSelected) {
      query.setCategories([]);
      return;
    }
    query.setCategories(
      RelationshipCategorySchema.options.filter((category) => next.includes(category)),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 sm:flex-1">
          <DebouncedSearchInput
            clearLabel={t("searchClear")}
            isCommittable={alwaysCommittable}
            label={t("searchLabel")}
            maxLength={CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMax}
            onClear={() => query.setSearch("")}
            onSearch={query.setSearch}
            placeholder={t("searchPlaceholder")}
            value={state.relQ}
          />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <RelationshipFilters
            activeCount={activeFilterCount ?? countRelationshipAdvancedFilters(advancedFilters)}
            bookOptions={bookOptions}
            onApply={query.setAdvancedFilters}
            values={advancedFilters}
          />
          <RelationshipSort onChange={query.setSort} value={state.relSort} />
          {onCreate === undefined ? null : (
            <Button className="h-10 shrink-0" onClick={onCreate} type="button">
              <UiIcon name="plus" size={16} />
              <span className="max-sm:sr-only">{t("create")}</span>
            </Button>
          )}
        </div>
      </div>

      {query.isSearchTooShort ? (
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {t("searchTooShort", { min: CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMin })}
        </p>
      ) : null}

      {categoryChips === undefined ? (
        <div className="-mx-1 -my-1 no-scrollbar overflow-x-auto px-1 py-1">
          <ChipGroup
            className="flex-nowrap"
            label={t("categoriesLabel")}
            mode="multi"
            onValueChange={selectCategories}
            options={RelationshipCategorySchema.options.map((category) => ({
              label: labels.category(category),
              value: category,
            }))}
            size="sm"
            value={state.relCat}
          />
        </div>
      ) : (
        <ChipGroup
          countsPending={categoryChips.counts === null}
          label={t("categoriesLabel")}
          mode="multi"
          onValueChange={selectCategories}
          options={[
            {
              count: categoryChips.counts?.all,
              label: categoryChips.allLabel,
              value: RELATIONSHIP_CATEGORY_ALL,
            },
            ...categoryChips.visibleCategories.map((category) => ({
              count: categoryChips.counts?.byCategory[category],
              label: labels.category(category),
              value: category,
            })),
          ]}
          size="sm"
          value={isAllCategoriesSelected ? [RELATIONSHIP_CATEGORY_ALL] : state.relCat}
        />
      )}

      {footer === undefined ? (
        <RelationshipListClearAll label={t("clearAll")} query={query} />
      ) : (
        footer
      )}
    </div>
  );
}

function alwaysCommittable(): boolean {
  return true;
}

function RelationshipListClearAll({
  label,
  query,
}: {
  label: string;
  query: UseRelationshipListQueryResult;
}) {
  if (!query.hasListState) return null;

  return (
    <div>
      <Button className="h-auto p-0" onClick={query.clearAll} size="sm" variant="link">
        {label}
      </Button>
    </div>
  );
}
