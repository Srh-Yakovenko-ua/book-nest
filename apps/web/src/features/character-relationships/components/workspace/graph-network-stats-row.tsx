"use client";

import type { ReactNode } from "react";

import { Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import type { UiIconName } from "@/components/icons";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { formatNumber } from "@/lib/format";

import type {
  GraphNetworkStats,
  GraphNetworkStatsScope,
  GraphNetworkTotals,
} from "../../model/workspace/graph-network-stats";

type NetworkScopeNote = "filtered" | "partial";

type NetworkStatKey = keyof GraphNetworkTotals;

const NETWORK_STATS_ROW = {
  card: "h-full justify-center @max-2xl/workspace:**:data-[slot=stat-card-icon]:hidden",
  cards: [
    { icon: "users-round", key: "characters" },
    { icon: "layers", key: "groups" },
    { icon: "link", key: "pairs" },
  ],
  hint: "relative ms-1 inline-grid size-4 shrink-0 cursor-pointer place-items-center rounded-full align-middle text-muted-foreground outline-none after:absolute after:-inset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
  hintPlaceholder: "ms-1 inline-block size-4 align-middle",
  label: "text-xs @2xl/workspace:text-sm",
  list: "grid grid-cols-3 gap-2 @2xl/workspace:gap-3",
  row: "flex flex-col gap-2 @2xl/workspace:flex-row @2xl/workspace:items-center @2xl/workspace:gap-4",
  scopeNotes: {
    all: [],
    filtered: ["filtered"],
    partial: ["partial"],
    partialFiltered: ["filtered", "partial"],
  },
} as const satisfies {
  card: string;
  cards: readonly { icon: UiIconName; key: NetworkStatKey }[];
  hint: string;
  hintPlaceholder: string;
  label: string;
  list: string;
  row: string;
  scopeNotes: Record<GraphNetworkStatsScope, readonly NetworkScopeNote[]>;
};

export function GraphNetworkStatsRow({ stats }: { stats: GraphNetworkStats }) {
  const t = useTranslations("relationships.workspace.network.stats");
  const locale = useLocale();
  const scopeId = useId();

  if (stats.kind === "loading") {
    return (
      <div aria-hidden className={NETWORK_STATS_ROW.row}>
        <ul className={NETWORK_STATS_ROW.list}>
          {NETWORK_STATS_ROW.cards.map((card) => (
            <NetworkStatCard
              hint={
                card.key === "pairs" ? <span className={NETWORK_STATS_ROW.hintPlaceholder} /> : null
              }
              icon={card.icon}
              key={card.key}
              label={t(card.key)}
              value={<Skeleton className="inline-block h-5 w-10 align-baseline" />}
            />
          ))}
        </ul>
      </div>
    );
  }

  const notes: readonly NetworkScopeNote[] = NETWORK_STATS_ROW.scopeNotes[stats.scope];
  const hasNotes = notes.length > 0;

  return (
    <div className={NETWORK_STATS_ROW.row}>
      <ul
        aria-describedby={hasNotes ? scopeId : undefined}
        aria-label={t("label")}
        className={NETWORK_STATS_ROW.list}
      >
        {NETWORK_STATS_ROW.cards.map((card) => (
          <NetworkStatCard
            hint={card.key === "pairs" ? <PairsHint /> : null}
            icon={card.icon}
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

function NetworkStatCard({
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
        className={NETWORK_STATS_ROW.card}
        icon={icon}
        label={
          <span className={NETWORK_STATS_ROW.label}>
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

function PairsHint() {
  const t = useTranslations("relationships.workspace.network.stats");

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("pairsHintLabel")}
        className={NETWORK_STATS_ROW.hint}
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
