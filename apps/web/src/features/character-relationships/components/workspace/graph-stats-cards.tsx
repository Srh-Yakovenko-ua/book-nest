"use client";

import type { ReactNode } from "react";

import { Info } from "lucide-react";
import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";

export type GraphStatsCardSpec<Key extends string = string> = { icon: UiIconName; key: Key };

type GraphStatCardDensity = "context" | "row";

type GraphStatCardDensityStyle = {
  card: string;
  content: string;
  icon: "compact" | "sm";
  label: string;
  value: string;
};

export const GRAPH_STATS_ROW = {
  density: {
    context: {
      card: "px-2 py-1.5 sm:px-2 sm:py-1.5 @max-2xl/workspace:**:data-[slot=stat-card-icon]:hidden",
      content: "gap-2 sm:gap-2 *:flex-row-reverse *:items-center *:gap-1",
      icon: "sm",
      label: "text-xs whitespace-nowrap",
      value: "text-base",
    },
    row: {
      card: "h-full justify-center @max-2xl/workspace:**:data-[slot=stat-card-icon]:hidden",
      content: "",
      icon: "compact",
      label: "text-xs @2xl/workspace:text-sm",
      value: "",
    },
  },
  hint: "relative ms-1 inline-grid size-4 shrink-0 cursor-pointer place-items-center rounded-full align-middle text-muted-foreground outline-none after:absolute after:-inset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
  hintedKey: "pairs",
  hintPlaceholder: "ms-1 inline-block size-4 align-middle",
  list: "grid grid-cols-3 gap-2 @2xl/workspace:gap-3",
  row: "flex flex-col gap-2 @2xl/workspace:flex-row @2xl/workspace:items-center @2xl/workspace:gap-4",
  valueSkeleton: "inline-block h-5 w-10 align-baseline",
} as const satisfies {
  density: Record<GraphStatCardDensity, GraphStatCardDensityStyle>;
  hint: string;
  hintedKey: string;
  hintPlaceholder: string;
  list: string;
  row: string;
  valueSkeleton: string;
};

export function GraphStatCard({
  card,
  density = "row",
  hint,
  label,
  value,
}: {
  card: GraphStatsCardSpec;
  density?: GraphStatCardDensity;
  hint?: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <StatCardItem
      density={density}
      hint={hint ?? (card.key === GRAPH_STATS_ROW.hintedKey ? <PairsHint /> : null)}
      icon={card.icon}
      label={label}
      value={value}
    />
  );
}

export function GraphStatHint({ label, text }: { label: string; text: string }) {
  return (
    <Popover>
      <PopoverTrigger aria-label={label} className={GRAPH_STATS_ROW.hint} type="button">
        <Info aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className="w-64 text-sm">
        {text}
      </PopoverContent>
    </Popover>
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
            density="row"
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

  return <GraphStatHint label={t("pairsHintLabel")} text={t("pairsHint")} />;
}

function StatCardItem({
  density,
  hint,
  icon,
  label,
  value,
}: {
  density: GraphStatCardDensity;
  hint: ReactNode;
  icon: UiIconName;
  label: string;
  value: ReactNode;
}) {
  const style = GRAPH_STATS_ROW.density[density];

  return (
    <li>
      <StatCard
        className={style.card}
        contentClassName={style.content}
        icon={icon}
        iconBadgeSize={style.icon}
        label={
          <span className={style.label}>
            {label}
            {hint}
          </span>
        }
        labelOverflow="wrap"
        size="compact"
        value={value}
        valueClassName={style.value}
      />
    </li>
  );
}
