"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { cn } from "@/lib/utils";

import type { TreeLegendKey } from "../../model/workspace/graph-tree-legend-keys";
import type { TreePairStyle } from "../../model/workspace/graph-tree-pairs";

import { GRAPH_TREE_LINEAGE_DASH, GRAPH_TREE_TONES } from "./graph-tree-tones";

const LEGEND_LOOKS = {
  adoptive: { dash: GRAPH_TREE_LINEAGE_DASH.adoptive, style: "lineage" },
  biological: { dash: GRAPH_TREE_LINEAGE_DASH.biological, style: "lineage" },
  conflict: { dash: GRAPH_TREE_TONES.conflict.dash, style: "conflict" },
  distant: { dash: GRAPH_TREE_TONES.distant.dash, style: "distant" },
  exUnions: { dash: GRAPH_TREE_TONES.exUnions.dash, style: "exUnions" },
  guardians: { dash: GRAPH_TREE_TONES.guardians.dash, style: "guardians" },
  marriages: { dash: GRAPH_TREE_TONES.marriages.dash, style: "marriages" },
  siblings: { dash: GRAPH_TREE_TONES.siblings.dash, style: "siblings" },
  step: { dash: GRAPH_TREE_LINEAGE_DASH.step, style: "lineage" },
} as const satisfies Record<TreeLegendKey, { dash: string | undefined; style: TreePairStyle }>;

const LEGEND_SIDE_FRAME = {
  branch: "h-4 w-7 rounded-full border border-dashed border-muted-foreground/60",
  genealogy:
    "h-4 w-8 rounded-full border-2 border-dashed border-muted-foreground bg-card shadow-soft",
} as const satisfies Record<GraphTreeLegendScope, string>;

type GraphTreeLegendListProps = GraphTreeLegendProps & {
  className: string;
  labelledBy: string;
};

type GraphTreeLegendProps = {
  keys: readonly TreeLegendKey[];
  scope?: GraphTreeLegendScope;
  showSide: boolean;
};

type GraphTreeLegendScope = "branch" | "genealogy";

export function GraphTreeLegend({ keys, scope = "branch", showSide }: GraphTreeLegendProps) {
  const t = useTranslations("relationships.workspace.tree.legend");
  const titleId = useId();
  if (keys.length === 0 && !showSide) return null;

  return (
    <div className="flex shrink-0 items-start gap-3 border-t border-border bg-card/80 p-3">
      <p className="shrink-0 text-xs font-semibold text-muted-foreground" id={titleId}>
        {t("title")}
      </p>
      <GraphTreeLegendList
        className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5"
        keys={keys}
        labelledBy={titleId}
        scope={scope}
        showSide={showSide}
      />
    </div>
  );
}

export function GraphTreeLegendList({
  className,
  keys,
  labelledBy,
  scope = "branch",
  showSide,
}: GraphTreeLegendListProps) {
  const t = useTranslations("relationships.workspace.tree.legend");
  const isGenealogy = scope === "genealogy";
  const labelOf = (key: TreeLegendKey) =>
    isGenealogy && (key === "biological" || key === "distant")
      ? t(`genealogy.items.${key}`)
      : t(`items.${key}`);

  return (
    <ul aria-labelledby={labelledBy} className={className}>
      {keys.map((key) => (
        <LegendItem key={key} label={labelOf(key)} legendKey={key} />
      ))}
      {showSide ? (
        <li className="flex min-w-0 items-center gap-1.5 text-xs text-foreground">
          <span aria-hidden className={cn("shrink-0", LEGEND_SIDE_FRAME[scope])} />
          <span>{t(isGenealogy ? "genealogy.side" : "side")}</span>
        </li>
      ) : null}
    </ul>
  );
}

function LegendItem({ label, legendKey }: { label: string; legendKey: TreeLegendKey }) {
  const look = LEGEND_LOOKS[legendKey];
  const tone = GRAPH_TREE_TONES[look.style];
  const Icon = tone.icon;

  return (
    <li className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-foreground">
      <svg aria-hidden className="h-2 w-7 shrink-0 overflow-visible" viewBox="0 0 28 8">
        <line
          className={tone.line}
          strokeDasharray={look.dash}
          strokeLinecap="round"
          strokeWidth={2}
          x1={1}
          x2={27}
          y1={4}
          y2={4}
        />
      </svg>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", tone.iconColor)} />
      <span>{label}</span>
    </li>
  );
}
