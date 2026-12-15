"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { countActiveDimensions } from "@/lib/filters/count-active-dimensions";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { TreeOptionKey, TreeOptions } from "../../model/workspace/graph-tree-scene";

import { GRAPH_FILTER_PANELS } from "../../model/workspace/graph-filter-panels";
import { TREE_OPTION_KEYS } from "../../model/workspace/graph-tree-scene";

type GraphTreeFiltersPanelProps = {
  onChange: (options: TreeOptions) => void;
  options: TreeOptions;
  triggerId: string;
};

const TREE_OPTION_HINT = {
  distant: "distant",
  exUnions: null,
  guardians: "guardians",
  marriages: null,
  siblings: "siblings",
} as const satisfies Record<TreeOptionKey, Nullable<TreeOptionKey>>;

export function GraphTreeFiltersPanel({
  onChange,
  options,
  triggerId,
}: GraphTreeFiltersPanelProps) {
  const t = useTranslations("relationships.workspace.treeOptions");
  const optionId = useId();
  const { defaults, dimensions } = GRAPH_FILTER_PANELS.tree;
  const filterDraft = useFilterDraft<TreeOptions>({
    committed: options,
    defaults,
    isEqual: areFilterValuesEqual,
    onApply: onChange,
  });
  const { draft, setDraft } = filterDraft;

  return (
    <FilterSheet
      activeCount={countActiveDimensions(options, defaults, dimensions)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("lineage")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
      triggerId={triggerId}
    >
      <FilterSection description={t("hidesCharacters")} title={t("section")}>
        <ul className="flex flex-col gap-2.5">
          {TREE_OPTION_KEYS.map((key) => {
            const titleId = `${optionId}-${key}`;
            const hintId = `${titleId}-hint`;
            const hint = TREE_OPTION_HINT[key];
            return (
              <li key={key}>
                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    aria-describedby={hint ? hintId : undefined}
                    aria-labelledby={titleId}
                    checked={draft[key]}
                    className="mt-0.5"
                    onCheckedChange={(checked) =>
                      setDraft((current) => ({ ...current, [key]: checked === true }))
                    }
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground" id={titleId}>
                      {t(key)}
                    </span>
                    {hint ? (
                      <span className="text-xs text-muted-foreground" id={hintId}>
                        {t(`hints.${hint}`)}
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </FilterSection>
    </FilterSheet>
  );
}
