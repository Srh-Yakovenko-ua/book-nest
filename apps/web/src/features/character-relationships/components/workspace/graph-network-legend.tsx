"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

import { CONNECTION_EDGE_STYLES } from "./graph-connection-edge";

const NETWORK_LEGEND = {
  item: "flex items-center gap-1.5 text-xs text-foreground",
  lines: {
    aggregate: { dash: CONNECTION_EDGE_STYLES.dash, opacity: 1, width: 3 },
    dimmed: { dash: undefined, opacity: CONNECTION_EDGE_STYLES.dimmed.opacity, width: 1.5 },
    memberLink: { dash: CONNECTION_EDGE_STYLES.dash, opacity: 1, width: 1.5 },
    pair: { dash: undefined, opacity: 1, width: 2 },
  },
  sampleCount: 3,
  swatch: "flex h-4 shrink-0 items-center justify-center rounded border text-xs",
  swatches: {
    character: "size-4 rounded-full border-border bg-muted",
    count: "min-w-5 rounded-full border-border bg-card px-1 font-semibold",
    group: "w-6 border-border bg-card",
    neighbor: "w-6 border-dashed border-border bg-card",
    selected: "w-6 border-2 border-primary bg-card",
  },
} as const;

export type GraphNetworkLegendScene =
  { hasLinks: boolean; kind: "overview" } | { hasNeighbors: boolean; kind: "focus" };

type GraphNetworkLegendProps = {
  hasSelection: boolean;
  scene: GraphNetworkLegendScene;
};

type NetworkLegendLine = keyof typeof NETWORK_LEGEND.lines;

type NetworkLegendSwatch = keyof typeof NETWORK_LEGEND.swatches;

export function GraphNetworkLegend({ hasSelection, scene }: GraphNetworkLegendProps) {
  const t = useTranslations("relationships.workspace.network.legend");
  const [isOpen, setOpen] = useState(false);
  const listId = useId();
  const showsCount =
    scene.kind === "overview" ? scene.hasLinks : hasSelection && scene.hasNeighbors;

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-t border-border bg-card/80 px-3 py-2 @3xl/workspace:flex-row @3xl/workspace:items-center @3xl/workspace:gap-4">
      <button
        aria-controls={listId}
        aria-expanded={isOpen}
        className="flex min-h-8 cursor-pointer items-center gap-1 self-start rounded-sm text-xs font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring @3xl/workspace:hidden"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        {t("title")}
        <ChevronDown
          aria-hidden
          className={cn("size-4 transition-transform", isOpen && "rotate-180")}
        />
      </button>
      <p className="hidden shrink-0 text-xs font-semibold text-muted-foreground @3xl/workspace:block">
        {t("title")}
      </p>
      <ul
        aria-label={t("title")}
        className={cn(
          "min-w-0 flex-wrap gap-x-4 gap-y-1.5 @3xl/workspace:flex",
          isOpen ? "flex" : "hidden",
        )}
        id={listId}
      >
        {scene.kind === "overview" ? (
          <>
            <LegendSwatchItem kind="group" label={t("group")} />
            {scene.hasLinks ? (
              <>
                <LegendLineItem kind="aggregate" label={t("aggregate")} />
                <li className="text-xs text-muted-foreground">{t("thickness")}</li>
              </>
            ) : (
              <li className="text-xs text-muted-foreground">{t("noGroupLinks")}</li>
            )}
          </>
        ) : (
          <>
            <LegendSwatchItem kind="character" label={t("character")} />
            <LegendLineItem kind="pair" label={t("pair")} />
            {scene.hasNeighbors ? (
              <>
                <LegendLineItem kind="memberLink" label={t("memberLink")} />
                <LegendSwatchItem kind="neighbor" label={t("neighbor")} />
              </>
            ) : null}
          </>
        )}
        {showsCount ? <LegendSwatchItem kind="count" label={t("count")} /> : null}
        {hasSelection ? (
          <>
            <LegendSwatchItem kind="selected" label={t("selected")} />
            <LegendLineItem kind="dimmed" label={t("dimmed")} />
          </>
        ) : null}
      </ul>
    </div>
  );
}

function LegendLineItem({ kind, label }: { kind: NetworkLegendLine; label: string }) {
  const line = NETWORK_LEGEND.lines[kind];

  return (
    <li className={NETWORK_LEGEND.item}>
      <svg aria-hidden className="h-2 w-7 shrink-0 overflow-visible" viewBox="0 0 28 8">
        <line
          className="stroke-muted-foreground"
          opacity={line.opacity}
          strokeDasharray={line.dash}
          strokeLinecap="round"
          strokeWidth={line.width}
          x1={1}
          x2={27}
          y1={4}
          y2={4}
        />
      </svg>
      <span>{label}</span>
    </li>
  );
}

function LegendSwatchItem({ kind, label }: { kind: NetworkLegendSwatch; label: string }) {
  return (
    <li className={NETWORK_LEGEND.item}>
      <span aria-hidden className={cn(NETWORK_LEGEND.swatch, NETWORK_LEGEND.swatches[kind])}>
        {kind === "count" ? NETWORK_LEGEND.sampleCount : null}
      </span>
      <span>{label}</span>
    </li>
  );
}
