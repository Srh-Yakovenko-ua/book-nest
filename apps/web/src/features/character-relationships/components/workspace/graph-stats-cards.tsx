"use client";

import type { ReactNode } from "react";

import { Info } from "lucide-react";
import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";

export type GraphStatsCardSpec<Key extends string = string> = { icon: UiIconName; key: Key };

export const GRAPH_STATS_ROW = {
  card: "h-full justify-center @max-2xl/workspace:**:data-[slot=stat-card-icon]:hidden",
  hint: "relative ms-1 inline-grid size-4 shrink-0 cursor-pointer place-items-center rounded-full align-middle text-muted-foreground outline-none after:absolute after:-inset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
  hintedKey: "pairs",
  hintPlaceholder: "ms-1 inline-block size-4 align-middle",
  label: "text-xs @2xl/workspace:text-sm",
  list: "grid grid-cols-3 gap-2 @2xl/workspace:gap-3",
  row: "flex flex-col gap-2 @2xl/workspace:flex-row @2xl/workspace:items-center @2xl/workspace:gap-4",
  valueSkeleton: "inline-block h-5 w-10 align-baseline",
} as const;

export function GraphStatCard({
  card,
  label,
  value,
}: {
  card: GraphStatsCardSpec;
  label: string;
  value: string;
}) {
  return (
    <StatCardItem
      hint={card.key === GRAPH_STATS_ROW.hintedKey ? <PairsHint /> : null}
      icon={card.icon}
      label={label}
      value={value}
    />
  );
}

export function GraphStatsSkeleton({
  cards,
}: {
  cards: readonly (GraphStatsCardSpec & { label: string })[];
}) {
  return (
    <div aria-hidden className={GRAPH_STATS_ROW.row}>
      <ul className={GRAPH_STATS_ROW.list}>
        {cards.map((card) => (
          <StatCardItem
            hint={
              card.key === GRAPH_STATS_ROW.hintedKey ? (
                <span className={GRAPH_STATS_ROW.hintPlaceholder} />
              ) : null
            }
            icon={card.icon}
            key={card.key}
            label={card.label}
            value={<Skeleton className={GRAPH_STATS_ROW.valueSkeleton} />}
          />
        ))}
      </ul>
    </div>
  );
}

function PairsHint() {
  const t = useTranslations("relationships.workspace.network.stats");

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("pairsHintLabel")}
        className={GRAPH_STATS_ROW.hint}
        type="button"
      >
        <Info aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t("pairsHintLabel")} className="w-64 text-sm">
        {t("pairsHint")}
      </PopoverContent>
    </Popover>
  );
}

function StatCardItem({
  hint,
  icon,
  label,
  value,
}: {
  hint: ReactNode;
  icon: UiIconName;
  label: string;
  value: ReactNode;
}) {
  return (
    <li>
      <StatCard
        className={GRAPH_STATS_ROW.card}
        icon={icon}
        label={
          <span className={GRAPH_STATS_ROW.label}>
            {label}
            {hint}
          </span>
        }
        labelOverflow="wrap"
        size="compact"
        value={value}
      />
    </li>
  );
}
