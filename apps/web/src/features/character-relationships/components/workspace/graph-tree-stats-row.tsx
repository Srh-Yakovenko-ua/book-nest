"use client";

import { useLocale, useTranslations } from "next-intl";

import { formatNumber } from "@/lib/format";

import type { GraphTreeStats, GraphTreeTotals } from "../../model/workspace/graph-tree-stats";
import type { GraphStatsCardSpec } from "./graph-stats-cards";

import { GRAPH_STATS_ROW, GraphStatCard, GraphStatsSkeleton } from "./graph-stats-cards";

const TREE_STATS_ROW = {
  cards: [
    { icon: "users-round", key: "characters" },
    { icon: "link", key: "pairs" },
    { icon: "share", key: "relationships" },
  ],
} as const satisfies { cards: readonly GraphStatsCardSpec<keyof GraphTreeTotals>[] };

export function GraphTreeStatsRow({ stats }: { stats: GraphTreeStats }) {
  const t = useTranslations("relationships.workspace.tree.stats");
  const locale = useLocale();

  if (stats.kind === "loading") {
    return (
      <GraphStatsSkeleton
        cards={TREE_STATS_ROW.cards.map((card) => ({ ...card, label: t(card.key) }))}
      />
    );
  }

  return (
    <div className={GRAPH_STATS_ROW.row}>
      <ul aria-label={t("label")} className={GRAPH_STATS_ROW.list}>
        {TREE_STATS_ROW.cards.map((card) => (
          <GraphStatCard
            card={card}
            key={card.key}
            label={t(card.key)}
            value={formatNumber(stats.totals[card.key], locale)}
          />
        ))}
      </ul>
    </div>
  );
}
