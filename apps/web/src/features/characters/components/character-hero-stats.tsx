"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { BookOpen, Network, NotebookPen, StickyNote, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import type { CharacterRelationshipSummaryQuery } from "@/features/character-relationships";

import { TooltipHint } from "@/components/tooltip-hint";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { type HeroStatValue, heroStatValueOf } from "../model/character-hero-stat";

type CharacterHeroStatsProps = {
  appearancesCount: number;
  facts: CharacterFactsSummary;
  notes: HeroNotesStat;
  onOpenAppearances: () => void;
  onOpenFacts: Nullable<() => void>;
  onOpenRelationships: () => void;
  relationships: CharacterRelationshipSummaryQuery;
};

type HeroNotesStat = {
  onOpen: Nullable<() => void>;
  value: HeroStatValue;
};

type HeroStat = {
  hint: string;
  icon: LucideIcon;
  key: string;
  label: string;
  onSelect: Nullable<() => void>;
  value: HeroStatValue;
};

type HeroStatLabels = {
  count: (count: number) => string;
  error: string;
  loading: string;
};

const HERO_STAT = {
  itemClassName:
    "flex w-full min-w-0 flex-col items-start gap-1 rounded-lg px-2.5 py-1.5 text-left",
  unknownValue: "—",
} as const;

export function CharacterHeroStats({
  appearancesCount,
  facts,
  notes,
  onOpenAppearances,
  onOpenFacts,
  onOpenRelationships,
  relationships,
}: CharacterHeroStatsProps) {
  const t = useTranslations("characters.page.hub.stats");
  const tFacts = useTranslations("characters.facts");
  const factsValue = heroStatValueOf({ count: factsTotalOf(facts), isError: facts.isError });
  const charactersValue = heroStatValueOf({
    count: relationships.data?.totalCount ?? null,
    isError: relationships.isError,
  });
  const relationshipsValue = heroStatValueOf({
    count: relationships.data?.relationshipCount ?? null,
    isError: relationships.isError,
  });

  const stats: HeroStat[] = [
    {
      hint: t("hints.books"),
      icon: BookOpen,
      key: "books",
      label: t("books", { count: appearancesCount }),
      onSelect: appearancesCount === 0 ? null : onOpenAppearances,
      value: { count: appearancesCount, kind: "count" },
    },
    {
      hint: onOpenFacts === null ? tFacts("noAppearances.title") : t("hints.facts"),
      icon: NotebookPen,
      key: "facts",
      label: statLabelOf({
        labels: {
          count: (count) => t("facts", { count }),
          error: t("unavailable.facts"),
          loading: t("unknown.facts"),
        },
        value: factsValue,
      }),
      onSelect: onOpenFacts,
      value: factsValue,
    },
    {
      hint: t("hints.charactersGlobal"),
      icon: Users,
      key: "characters",
      label: statLabelOf({
        labels: {
          count: (count) => t("characters", { count }),
          error: t("unavailable.characters"),
          loading: t("unknown.characters"),
        },
        value: charactersValue,
      }),
      onSelect: onOpenRelationships,
      value: charactersValue,
    },
    {
      hint: t("hints.relationshipsGlobal"),
      icon: Network,
      key: "relationships",
      label: statLabelOf({
        labels: {
          count: (count) => t("relationships", { count }),
          error: t("unavailable.relationships"),
          loading: t("unknown.relationships"),
        },
        value: relationshipsValue,
      }),
      onSelect: onOpenRelationships,
      value: relationshipsValue,
    },
    {
      hint: t("hints.notes"),
      icon: StickyNote,
      key: "notes",
      label: statLabelOf({
        labels: {
          count: (count) => t("notes", { count }),
          error: t("unavailable.notes"),
          loading: t("unknown.notes"),
        },
        value: notes.value,
      }),
      onSelect: notes.onOpen,
      value: notes.value,
    },
  ];

  return (
    <div className="@container">
      <ul
        aria-label={t("label")}
        className="-mx-2.5 grid grid-cols-2 gap-x-1 gap-y-0.5 @lg:grid-cols-5 @lg:gap-0"
      >
        {stats.map((stat) => (
          <li
            className="flex min-w-0 border-border @lg:not-first:border-l @lg:not-first:pl-1"
            key={stat.key}
          >
            <HeroStatItem stat={stat} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeroStatFigure({ value }: { value: HeroStatValue }) {
  const tCommon = useTranslations("common");

  switch (value.kind) {
    case "count":
      return (
        <span className="font-heading text-2xl leading-none font-semibold text-ink tabular-nums">
          {value.count}
        </span>
      );
    case "error":
      return (
        <span className="font-heading text-2xl leading-none font-semibold text-error">
          {HERO_STAT.unknownValue}
        </span>
      );
    case "loading":
      return (
        <>
          <Skeleton aria-hidden className="h-6 w-8 rounded-md" />
          <span className="sr-only">{tCommon("loading")}</span>
        </>
      );
    default:
      return assertNever(value);
  }
}

function HeroStatItem({ stat }: { stat: HeroStat }) {
  const hintId = useId();
  const Icon = stat.icon;
  const content = (
    <>
      <span className="flex items-center gap-1.5">
        <Icon aria-hidden className="size-4.5 shrink-0 text-brand" />
        <HeroStatFigure value={stat.value} />
      </span>
      <span className="sr-only"> </span>
      <span
        className={cn(
          "text-xs leading-snug break-words transition-colors group-hover/stat:text-foreground",
          stat.value.kind === "error" ? "text-error" : "text-muted-foreground",
        )}
      >
        {stat.label}
      </span>
    </>
  );

  if (stat.onSelect === null) {
    return (
      <p className={HERO_STAT.itemClassName}>
        {content}
        <span className="sr-only">. {stat.hint}</span>
      </p>
    );
  }

  return (
    <>
      <TooltipHint label={stat.hint}>
        <button
          aria-describedby={hintId}
          className={cn(
            HERO_STAT.itemClassName,
            "group/stat cursor-pointer transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
          )}
          onClick={stat.onSelect}
          type="button"
        >
          {content}
        </button>
      </TooltipHint>
      <span hidden id={hintId}>
        {stat.hint}
      </span>
    </>
  );
}

function statLabelOf({ labels, value }: { labels: HeroStatLabels; value: HeroStatValue }): string {
  switch (value.kind) {
    case "count":
      return labels.count(value.count);
    case "error":
      return labels.error;
    case "loading":
      return labels.loading;
    default:
      return assertNever(value);
  }
}
