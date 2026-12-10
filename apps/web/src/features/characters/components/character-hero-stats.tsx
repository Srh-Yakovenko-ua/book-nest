"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { CharacterRelationshipSummaryQuery } from "@/features/character-relationships";

import { cn } from "@/lib/utils";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";

type CharacterHeroStatsProps = {
  appearancesCount: number;
  facts: CharacterFactsSummary;
  onOpenAppearances: () => void;
  onOpenFacts: () => void;
  onOpenRelationships: () => void;
  relationships: CharacterRelationshipSummaryQuery;
};

type HeroStat = {
  key: string;
  label: string;
  onSelect: Nullable<() => void>;
  value: Nullable<number>;
};

const UNKNOWN_STAT = "—";

export function CharacterHeroStats({
  appearancesCount,
  facts,
  onOpenAppearances,
  onOpenFacts,
  onOpenRelationships,
  relationships,
}: CharacterHeroStatsProps) {
  const t = useTranslations("characters.page.hub.stats");
  const factsTotal = factsTotalOf(facts);
  const charactersTotal = relationships.data?.totalCount ?? null;
  const relationshipsTotal = relationships.data?.relationshipCount ?? null;

  const stats: HeroStat[] = [
    {
      key: "books",
      label: t("books", { count: appearancesCount }),
      onSelect: appearancesCount === 0 ? null : onOpenAppearances,
      value: appearancesCount,
    },
    {
      key: "facts",
      label:
        facts.kind === "global"
          ? t("factsChooseBook")
          : factsTotal === null
            ? t("unknown.facts")
            : t("facts", { count: factsTotal }),
      onSelect: onOpenFacts,
      value: factsTotal,
    },
    {
      key: "characters",
      label:
        charactersTotal === null
          ? t("unknown.characters")
          : t("characters", { count: charactersTotal }),
      onSelect: onOpenRelationships,
      value: charactersTotal,
    },
    {
      key: "relationships",
      label:
        relationshipsTotal === null
          ? t("unknown.relationships")
          : t("relationships", { count: relationshipsTotal }),
      onSelect: onOpenRelationships,
      value: relationshipsTotal,
    },
  ];

  return (
    <div className="@container">
      <ul aria-label={t("label")} className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
        {stats.map((stat) => (
          <li className="flex min-w-0" key={stat.key}>
            <HeroStatItem stat={stat} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeroStatItem({ stat }: { stat: HeroStat }) {
  const content = (
    <>
      <span className="font-heading text-lg leading-tight font-semibold text-ink tabular-nums">
        {stat.value ?? UNKNOWN_STAT}
      </span>
      <span className="sr-only"> </span>
      <span className="text-xs leading-snug break-words text-muted-foreground transition-colors group-hover/stat:text-foreground">
        {stat.label}
      </span>
    </>
  );
  const itemClassName =
    "flex w-full min-w-0 flex-col items-start gap-0.5 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-left";

  if (stat.onSelect === null) {
    return <p className={itemClassName}>{content}</p>;
  }

  return (
    <button
      className={cn(
        itemClassName,
        "group/stat cursor-pointer transition-colors outline-none hover:border-accent-border hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
      onClick={stat.onSelect}
      type="button"
    >
      {content}
    </button>
  );
}
