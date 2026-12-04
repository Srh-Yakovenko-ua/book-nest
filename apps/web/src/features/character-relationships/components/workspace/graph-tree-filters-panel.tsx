"use client";

import type { Nullable } from "@app/shared";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

import type { TreeOptionKey, TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphFiltersLabels, GraphFiltersTriggerSize } from "./graph-filters-sheet";

import { toTreeFilterChanges } from "../../model/workspace/graph-tree-filter-changes";
import { TREE_OPTION_KEYS, TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { GraphFiltersSheet } from "./graph-filters-sheet";

type GraphTreeFiltersPanelProps = {
  labels?: GraphFiltersLabels;
  onChange: (options: TreeOptions) => void;
  options: TreeOptions;
  triggerId: string;
  triggerSize?: GraphFiltersTriggerSize;
};

const TREE_OPTION_HINT = {
  distant: "distant",
  exUnions: null,
  guardians: "guardians",
  marriages: null,
  siblings: "siblings",
} as const satisfies Record<TreeOptionKey, Nullable<TreeOptionKey>>;

export function GraphTreeFiltersPanel({
  labels,
  onChange,
  options,
  triggerId,
  triggerSize,
}: GraphTreeFiltersPanelProps) {
  const t = useTranslations("relationships.workspace.treeOptions");
  const ids = { note: useId(), option: useId(), section: useId() };
  const firstCheckboxRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<TreeOptions>(TREE_SCENE.defaultOptions);
  const isDraftChanged = toTreeFilterChanges(draft).length > 0;

  return (
    <GraphFiltersSheet
      count={toTreeFilterChanges(options).length}
      description={t("lineage")}
      labels={labels}
      onApply={() => onChange(draft)}
      onOpenChange={(open) => {
        if (open) setDraft(options);
      }}
      reset={null}
      triggerId={triggerId}
      triggerSize={triggerSize}
    >
      <div
        aria-describedby={ids.note}
        aria-labelledby={ids.section}
        className="flex flex-col gap-3"
        role="group"
      >
        <h3 className="text-sm font-medium" id={ids.section}>
          {t("section")}
        </h3>
        <ul className="flex flex-col gap-2.5">
          {TREE_OPTION_KEYS.map((key, index) => {
            const titleId = `${ids.option}-${key}`;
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
                    ref={index === 0 ? firstCheckboxRef : undefined}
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
        <p className="text-xs text-muted-foreground" id={ids.note}>
          {t("hidesCharacters")}
        </p>
        {isDraftChanged ? (
          <div className="flex flex-col border-t border-border pt-3">
            <Button
              className="self-start"
              onClick={() => {
                setDraft(TREE_SCENE.defaultOptions);
                firstCheckboxRef.current?.focus();
              }}
              type="button"
              variant="ghost"
            >
              <RotateCcw aria-hidden className="size-4" />
              {t("reset")}
            </Button>
          </div>
        ) : null}
      </div>
    </GraphFiltersSheet>
  );
}
