"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import { formatNumber } from "@/lib/format";

import type {
  GraphNetworkStats,
  GraphNetworkStatsScope,
  GraphNetworkTotals,
} from "../../model/workspace/graph-network-stats";
import type { GraphStatsCardSpec } from "./graph-stats-cards";

import { GRAPH_STATS_ROW, GraphStatCard, GraphStatsSkeleton } from "./graph-stats-cards";

type NetworkScopeNote = "filtered" | "partial";

const NETWORK_STATS_ROW = {
  cards: [
    { icon: "users-round", key: "characters" },
    { icon: "layers", key: "groups" },
    { icon: "link", key: "pairs" },
  ],
  scopeNotes: {
    all: [],
    filtered: ["filtered"],
    partial: ["partial"],
    partialFiltered: ["filtered", "partial"],
  },
} as const satisfies {
  cards: readonly GraphStatsCardSpec<keyof GraphNetworkTotals>[];
  scopeNotes: Record<GraphNetworkStatsScope, readonly NetworkScopeNote[]>;
};

export function GraphNetworkStatsRow({ stats }: { stats: GraphNetworkStats }) {
  const t = useTranslations("relationships.workspace.network.stats");
  const locale = useLocale();
  const scopeId = useId();

  if (stats.kind === "loading") {
    return (
      <GraphStatsSkeleton
        cards={NETWORK_STATS_ROW.cards.map((card) => ({ ...card, label: t(card.key) }))}
      />
    );
  }

  const notes: readonly NetworkScopeNote[] = NETWORK_STATS_ROW.scopeNotes[stats.scope];
  const hasNotes = notes.length > 0;

  return (
    <div className={GRAPH_STATS_ROW.row}>
      <ul
        aria-describedby={hasNotes ? scopeId : undefined}
        aria-label={t("label")}
        className={GRAPH_STATS_ROW.list}
      >
        {NETWORK_STATS_ROW.cards.map((card) => (
          <GraphStatCard
            card={card}
            key={card.key}
            label={t(card.key)}
            value={formatNumber(stats.totals[card.key], locale)}
          />
        ))}
      </ul>
      {hasNotes ? (
        <div className="flex flex-col text-xs text-muted-foreground" id={scopeId}>
          {notes.map((note) => (
            <p key={note}>{t(`scope.${note}`)}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
