"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { cn } from "@/lib/utils";

import type { GraphPairTone } from "../../model/workspace/graph-person-semantics";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { GRAPH_PERSON_TONES } from "./graph-person-tones";

type GraphPersonLegendListProps = {
  className: string;
  labelledBy: string;
  tones: readonly GraphPairTone[];
};

type GraphPersonLegendProps = {
  tones: readonly GraphPairTone[];
};

export function GraphPersonLegend({ tones }: GraphPersonLegendProps) {
  const t = useTranslations("relationships.workspace.legend");
  const titleId = useId();
  if (tones.length === 0) return null;

  return (
    <div className="flex shrink-0 items-start gap-3 border-t border-border bg-card/80 p-3">
      <p className="shrink-0 text-xs font-semibold text-muted-foreground" id={titleId}>
        {t("title")}
      </p>
      <GraphPersonLegendList
        className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5"
        labelledBy={titleId}
        tones={tones}
      />
    </div>
  );
}

export function GraphPersonLegendList({
  className,
  labelledBy,
  tones,
}: GraphPersonLegendListProps) {
  const t = useTranslations("relationships.workspace.legend");
  const labels = useRelationshipLabels();

  return (
    <ul aria-labelledby={labelledBy} className={className}>
      {tones.map((tone) => (
        <LegendItem
          key={tone}
          label={tone === "mixed" || tone === "masked" ? t(tone) : labels.category(tone)}
          tone={tone}
        />
      ))}
    </ul>
  );
}

function LegendItem({ label, tone }: { label: string; tone: GraphPairTone }) {
  const style = GRAPH_PERSON_TONES[tone];
  const Icon = style.icon;

  return (
    <li className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-foreground">
      <svg aria-hidden className="h-2 w-7 shrink-0 overflow-visible" viewBox="0 0 28 8">
        <line
          className={style.line}
          strokeDasharray={style.dash}
          strokeLinecap="round"
          strokeWidth={2}
          x1={1}
          x2={27}
          y1={4}
          y2={4}
        />
      </svg>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", style.iconColor)} />
      <span>{label}</span>
    </li>
  );
}
