"use client";

import type { TagColor } from "@app/shared";

import { TAG_COLORS, TagTypeSchema } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { PALETTE_SWATCH, PaletteSwatchButton } from "@/components/palette-swatch";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { TagsAdvancedFiltersValue } from "../model/use-tag-query";

import { TagColorSelection } from "./tag-color-swatch";

type TagsAdvancedFiltersProps = {
  onApply: (filters: TagsAdvancedFiltersValue) => void;
  value: TagsAdvancedFiltersValue;
};

const TAGS_FILTER_DEFAULTS: TagsAdvancedFiltersValue = { color: [], type: [] };

const TAGS_FILTER_DIMENSIONS: readonly FilterDimension<TagsAdvancedFiltersValue>[] = [
  filterFieldsDimension<TagsAdvancedFiltersValue>({ id: "type", keys: ["type"] }),
  filterFieldsDimension<TagsAdvancedFiltersValue>({ id: "color", keys: ["color"] }),
];

export function TagsAdvancedFilters({ onApply, value }: TagsAdvancedFiltersProps) {
  const t = useTranslations("tags.advancedFilters");
  const tType = useTranslations("tags.types");
  const tColor = useTranslations("tags.colors");
  const filterDraft = useFilterDraft({
    committed: value,
    defaults: TAGS_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply,
  });
  const { draft, patchDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={countActiveDimensions(value, TAGS_FILTER_DEFAULTS, TAGS_FILTER_DIMENSIONS)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.types")}>
        <ChipGroup
          label={t("sections.types")}
          mode="multi"
          onValueChange={(next) => patchDraft({ type: parseAll(next, TagTypeSchema.options) })}
          options={TagTypeSchema.options.map((type) => ({ label: tType(type), value: type }))}
          size="sm"
          value={draft.type}
        />
      </FilterSection>

      <FilterSection title={t("sections.colors")}>
        <div className="flex flex-col gap-2">
          <ul aria-label={t("sections.colors")} className={PALETTE_SWATCH.grid}>
            {TAG_COLORS.map((color) => {
              const isSelected = draft.color.includes(color);
              return (
                <li key={color}>
                  <PaletteSwatchButton
                    aria-label={tColor(color)}
                    aria-pressed={isSelected}
                    color={color}
                    isSelected={isSelected}
                    onClick={() => patchDraft({ color: toggleColor(draft.color, color) })}
                    tooltip={tColor(color)}
                  />
                </li>
              );
            })}
          </ul>
          <TagColorSelection colors={draft.color} />
        </div>
      </FilterSection>
    </FilterSheet>
  );
}

function parseAll<TValue extends string>(values: string[], allowed: readonly TValue[]): TValue[] {
  return allowed.filter((option) => values.includes(option));
}

function toggleColor(colors: readonly TagColor[], color: TagColor): TagColor[] {
  return colors.includes(color)
    ? colors.filter((selected) => selected !== color)
    : TAG_COLORS.filter((option) => option === color || colors.includes(option));
}
